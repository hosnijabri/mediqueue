/**
 * Mobile Controller — patient mobile app (Capacitor). Read-only view of ONE booking + its queue ticket.
 *
 * Auth: the patient links a booking with its reference code AND the phone number used to book
 * (reference codes only have 4 random digits, so the code alone is guessable). They get a token
 * scoped to that single reservation, signed with a separate secret so no staff/website route
 * (authenticateToken) will ever accept it.
 */

import jwt from 'jsonwebtoken';
import prisma from '../db.js';
import { randomUUID } from 'crypto';
import { appointmentStatus, MINUTES_PER_PATIENT } from './agendaController.js';
import { localDateStr, localTimeStr } from './scheduleController.js';
import { saveFeedback, prescriptionGroupsFor } from './clinicalController.js';
import { LANGS, normLang } from '../i18n.js';
import { makeRateLimiter } from '../utils/rateLimit.js';

const secret = () => `${process.env.JWT_SECRET}:mobile`; // read lazily: dotenv loads after imports; server.js refuses to start without JWT_SECRET

// ── brute-force guard for /link ───────────────────────────────────────────────
const rateLimited = makeRateLimiter(10, 15 * 60 * 1000);

const digits = (s) => (s || '').replace(/\D/g, '');
// Compare the last 8 digits so "+216 55 123 456" and "55123456" match. The booking form accepts any
// non-empty phone, so short numbers must match too (they compare in full; "555" never matches "55555555").
export const samePhone = (a, b) => {
  const x = digits(a), y = digits(b);
  return x !== '' && x.slice(-8) === y.slice(-8);
};

/**
 * Patients really waiting for this doctor on this day, in the order staff will see them
 * (priority first, then ticket number). Only WAITING counts: called, in-consultation, completed and
 * cancelled tickets are not "ahead", and neither is a ticket issued at booking time by the old flow
 * whose patient never checked in (reservation not CHECKED_IN). Walk-ins have no reservation and count.
 */
export function waitingQueue(doctorId, serviceDay) {
  return prisma.queueTicket.findMany({
    where: { doctorId, serviceDay, status: 'WAITING', OR: [{ reservationId: null }, { Reservation: { status: 'CHECKED_IN' } }] },
    orderBy: [{ priority: 'desc' }, { ticketNumber: 'asc' }],
    select: { id: true, patientId: true, ticketNumber: true, createdAt: true },
  });
}

/**
 * Position / patients ahead / wait for one ticket. A WAITING ticket has its place in line; once called or
 * in consultation the patient is at the front (position 1). Finished tickets have no position.
 */
export async function getQueueState(ticket) {
  if (ticket.status === 'CALLED' || ticket.status === 'IN_CONSULTATION') return { position: 1, ahead: 0, estWaitMins: 0 };
  const idx = ticket.status === 'WAITING'
    ? (await waitingQueue(ticket.doctorId, ticket.serviceDay)).findIndex((t) => t.id === ticket.id)
    : -1;
  return idx === -1
    ? { position: null, ahead: 0, estWaitMins: 0 }
    : { position: idx + 1, ahead: idx, estWaitMins: idx * MINUTES_PER_PATIENT };
}

async function buildStatus(reservationId) {
  const r = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      Patient: { select: { fullName: true } },
      Doctor: { include: { User: { select: { fullName: true } }, Department: { select: { name: true } } } },
      QueueTicket: true,
    },
  });
  if (!r) return null;
  const status = appointmentStatus(r);
  const t = r.QueueTicket;
  const time = localTimeStr(r.scheduledAt);
  const feedbackGiven = t ? (await prisma.feedback.count({ where: { Consultation: { ticketId: t.id } } })) > 0 : false;
  return {
    reference: r.reference,
    status, // BOOKED | CHECKED_IN | IN_CONSULT | COMPLETED | CANCELLED | NO_SHOW
    patientName: r.Patient?.fullName,
    doctorName: r.Doctor?.User?.fullName,
    departmentName: r.Doctor?.Department?.name,
    date: localDateStr(r.scheduledAt),
    time: time === '00:00' ? null : time,
    // Only after check-in: a ticket created by the old booking flow must not leak a queue number.
    queue: t && status !== 'BOOKED'
      ? { ticketId: t.id, ticketNumber: t.ticketNumber, status: t.status, calledAt: t.calledAt, urgent: t.priority !== 'STANDARD', feedbackGiven, ...(await getQueueState(t)) }
      : null,
  };
}

// ── POST /api/mobile/link  { reference, phone } ───────────────────────────────
export async function linkBooking(req, res) {
  try {
    if (rateLimited(req.ip)) {
      return res.status(429).json({ success: false, message: 'Too many attempts. Please try again in 15 minutes.' });
    }
    const { reference, phone } = req.body;
    if (!reference?.trim() || !phone?.trim()) {
      return res.status(400).json({ success: false, message: 'Reference code and phone number are required.' });
    }
    const r = await prisma.reservation.findUnique({
      where: { reference: reference.trim().toUpperCase() },
      select: { id: true, patientId: true, Patient: { select: { phone: true } } },
    });
    // Same answer for "unknown code" and "wrong phone" so codes can't be probed.
    if (!r || !samePhone(r.Patient?.phone, phone)) {
      return res.status(404).json({ success: false, message: 'No booking matches this code and phone number.' });
    }
    const token = jwt.sign({ typ: 'mobile', rid: r.id, pid: r.patientId }, secret(), { expiresIn: '14d' });
    res.json({ success: true, token, data: await buildStatus(r.id) });
  } catch (err) {
    console.error('linkBooking error:', err);
    res.status(500).json({ success: false, message: 'Failed to link booking.' });
  }
}

// ── Middleware: mobile token only ─────────────────────────────────────────────
export function requireMobile(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  try {
    const p = jwt.verify(token || '', secret());
    if (p.typ !== 'mobile') throw new Error('wrong token type');
    req.mobile = p;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Session expired. Please link your booking again.' });
  }
}

// ── GET /api/mobile/status ────────────────────────────────────────────────────
export async function getStatus(req, res) {
  try {
    const data = await buildStatus(req.mobile.rid);
    if (!data) return res.status(404).json({ success: false, message: 'Booking not found.' });
    res.json({ success: true, data });
  } catch (err) {
    console.error('mobile getStatus error:', err);
    res.status(500).json({ success: false, message: 'Failed to load status.' });
  }
}

// ── POST /api/mobile/push-token  { token, platform } · DELETE (unlink) ───────
export async function registerPushToken(req, res) {
  try {
    const { token, platform } = req.body;
    const lang = normLang(req.body.lang);
    if (typeof token !== 'string' || token.length < 20 || token.length > 4096 || !['android', 'ios'].includes(platform)) {
      return res.status(400).json({ success: false, message: 'Invalid push token.' });
    }
    await prisma.deviceToken.upsert({
      where: { token },
      update: { patientId: req.mobile.pid, platform, lang },
      create: { id: randomUUID(), token, platform, lang, patientId: req.mobile.pid },
    });
    res.json({ success: true });
  } catch (err) {
    console.error('registerPushToken error:', err);
    res.status(500).json({ success: false, message: 'Failed to register device.' });
  }
}

export async function removePushToken(req, res) {
  try {
    await prisma.deviceToken.deleteMany({ where: { token: String(req.body?.token || ''), patientId: req.mobile.pid } });
    res.json({ success: true });
  } catch (err) {
    console.error('removePushToken error:', err);
    res.status(500).json({ success: false, message: 'Failed to remove device.' });
  }
}

// ── POST /api/mobile/feedback  { consultationRating, waitingRating, comment } — own completed ticket only ──
export async function submitFeedback(req, res) {
  try {
    const r = await prisma.reservation.findUnique({ where: { id: req.mobile.rid }, select: { QueueTicket: { select: { id: true } } } });
    if (!r?.QueueTicket) return res.status(404).json({ success: false, message: 'Ticket not found.' });
    const out = await saveFeedback(r.QueueTicket.id, req.mobile.pid, req.body);
    if (out.code) return res.status(out.code).json({ success: false, message: out.message });
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('mobile submitFeedback error:', err);
    res.status(500).json({ success: false, message: 'Failed to save feedback.' });
  }
}

// ── PUT /api/mobile/lang  { lang } — the patient's language for push notifications ──
export async function setLang(req, res) {
  try {
    if (!LANGS.includes(req.body.lang)) return res.status(400).json({ success: false, message: 'Invalid language.' });
    await prisma.$transaction([
      prisma.patient.update({ where: { id: req.mobile.pid }, data: { lang: req.body.lang, updatedAt: new Date() } }),
      prisma.deviceToken.updateMany({ where: { patientId: req.mobile.pid }, data: { lang: req.body.lang } }),
    ]);
    res.json({ success: true });
  } catch (err) {
    console.error('mobile setLang error:', err);
    res.status(500).json({ success: false, message: 'Failed to save language.' });
  }
}

// ── GET /api/mobile/prescriptions: the linked patient's prescriptions ────────
export async function getPrescriptions(req, res) {
  try {
    const p = await prisma.patient.findUnique({ where: { id: req.mobile.pid }, select: { fullName: true } });
    res.json({ success: true, data: { patientName: p?.fullName || '', groups: await prescriptionGroupsFor(req.mobile.pid) } });
  } catch (err) {
    console.error('mobile getPrescriptions error:', err);
    res.status(500).json({ success: false, message: 'Failed to load prescriptions.' });
  }
}
