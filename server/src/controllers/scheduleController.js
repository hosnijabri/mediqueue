/**
 * Schedule Controller — doctor weekly working hours + date exceptions.
 * Read: DOCTOR / ADMIN (all doctors). Write: ADMIN, or the doctor for their own schedule.
 * Public: per-day availability for the patient booking form.
 */

import prisma from '../db.js';
import { randomUUID } from 'crypto';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// "YYYY-MM-DD" → Date at UTC midnight (matches how Prisma stores @db.Date)
const toDbDate = (s) => new Date(`${s}T00:00:00Z`);
const dateKey = (d) => d.toISOString().slice(0, 10);
const validRange = (a, b) => TIME_RE.test(a) && TIME_RE.test(b) && a < b;

export const SLOT_MINUTES = 15; // one appointment = one 15-min slot; bookings sit on this grid
// shortcut: doctors with no weekly schedule get fixed 09:00–17:00 hours; make configurable per clinic if needed.
const DEFAULT_START = '09:00';
const DEFAULT_END = '17:00';

/**
 * Availability for one date given loaded rules.
 * Returns { available, start, end, reason }; a doctor with no weekly schedule at all
 * is flagged "unrestricted" (any day) and gets the default hours.
 */
export function dayAvailability(dateStr, weekly, exceptions) {
  const ex = exceptions.find((e) => dateKey(e.date) === dateStr);
  if (ex) {
    return ex.isAvailable
      ? { available: true, start: ex.startTime, end: ex.endTime, reason: ex.reason }
      : { available: false, reason: ex.reason || 'Unavailable' };
  }
  if (weekly.length === 0) return { available: true, start: DEFAULT_START, end: DEFAULT_END, unrestricted: true };
  const dow = toDbDate(dateStr).getUTCDay();
  const w = weekly.find((s) => s.dayOfWeek === dow);
  return w ? { available: true, start: w.startTime, end: w.endTime } : { available: false, reason: 'Not a working day' };
}

/** Throws-free check used by createReservation. Returns null if OK, else an error message. */
export async function checkBookingSlot(doctorId, dateStr, time) {
  if (!DATE_RE.test(dateStr || '')) return 'A valid appointment date is required.';
  if (dateStr < localDateStr(new Date())) return 'The appointment date is in the past.';
  const [weekly, exceptions] = await Promise.all([
    prisma.doctorSchedule.findMany({ where: { doctorId } }),
    prisma.doctorScheduleException.findMany({ where: { doctorId, date: toDbDate(dateStr) } }),
  ]);
  const a = dayAvailability(dateStr, weekly, exceptions);
  if (!a.available) return `The doctor is not available on ${dateStr} (${a.reason}).`;
  if (!TIME_RE.test(time || '')) return 'Please choose an appointment time.';
  if (Number(time.slice(3)) % SLOT_MINUTES) return `Appointments start every ${SLOT_MINUTES} minutes (e.g. 09:00, 09:15).`;
  if (time < a.start || time >= a.end) return `Please choose a time between ${a.start} and ${a.end}.`;
  if (dateStr === localDateStr(new Date()) && time < localTimeStr(new Date())) return 'That time has already passed today.';
  return null;
}

// Reservations still BOOKED from today on that fall outside the doctor's current rules.
async function findConflicts(doctorId) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [weekly, exceptions, reservations] = await Promise.all([
    prisma.doctorSchedule.findMany({ where: { doctorId } }),
    prisma.doctorScheduleException.findMany({ where: { doctorId } }),
    prisma.reservation.findMany({
      where: { doctorId, status: 'BOOKED', scheduledAt: { gte: today } },
      select: { id: true, reference: true, scheduledAt: true },
    }),
  ]);
  return reservations.filter((r) => {
    const d = localDateStr(r.scheduledAt);
    const a = dayAvailability(d, weekly, exceptions);
    if (!a.available) return true;
    if (a.unrestricted) return false;
    const t = localTimeStr(r.scheduledAt);
    // Legacy date-only bookings (00:00) are only checked against the day, not the hours.
    return t !== '00:00' && (t < a.start || t >= a.end);
  });
}

const pad = (n) => String(n).padStart(2, '0');
export const localDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Legacy date-only bookings were stored at UTC midnight → report as "00:00" (no specific time).
export const localTimeStr = (d) => (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 ? '00:00' : `${pad(d.getHours())}:${pad(d.getMinutes())}`);

async function canEdit(req, doctorId) {
  if (req.user.role === 'ADMIN') return true;
  if (req.user.role !== 'DOCTOR') return false;
  const doc = await prisma.doctor.findUnique({ where: { id: doctorId }, select: { userId: true } });
  return doc?.userId === req.user.id;
}

async function logActivity(actorUserId, action, entityId, details) {
  try {
    await prisma.activityLog.create({
      data: { id: randomUUID(), action, entityType: 'DoctorSchedule', entityId, actorUserId, details },
    });
  } catch (err) {
    console.error('Failed to write activity log:', err);
  }
}

// ── GET /api/schedules?departmentId&specialty&doctorId&from&to ───────────────
export async function getSchedules(req, res) {
  try {
    const { departmentId, specialty, doctorId, from, to } = req.query;
    if (!DATE_RE.test(from || '') || !DATE_RE.test(to || '')) {
      return res.status(400).json({ success: false, message: 'from and to (YYYY-MM-DD) are required.' });
    }
    const isAdmin = req.user.role === 'ADMIN';

    const doctors = await prisma.doctor.findMany({
      where: {
        isActive: true,
        ...(departmentId && { departmentId }),
        ...(specialty && { specialty }),
        ...(doctorId && { id: doctorId }),
      },
      orderBy: { User: { fullName: 'asc' } },
      include: {
        User: { select: { id: true, fullName: true } },
        Department: { select: { id: true, name: true } },
        DoctorSchedule: { orderBy: { dayOfWeek: 'asc' } },
        DoctorScheduleException: {
          where: { date: { gte: toDbDate(from), lte: toDbDate(to) } },
          orderBy: { date: 'asc' },
        },
        Reservation: {
          where: {
            status: { in: ['BOOKED', 'CHECKED_IN'] },
            scheduledAt: { gte: new Date(`${from}T00:00:00`), lte: new Date(`${to}T23:59:59`) },
          },
          orderBy: { scheduledAt: 'asc' },
          select: { id: true, reference: true, scheduledAt: true, status: true, Patient: { select: { fullName: true } } },
        },
      },
    });

    const data = doctors.map((d) => {
      // Patient names only for admin or the doctor's own reservations (privacy).
      const own = isAdmin || d.userId === req.user.id;
      return {
        id: d.id,
        userId: d.userId,
        fullName: d.User?.fullName,
        departmentId: d.departmentId,
        departmentName: d.Department?.name,
        specialty: d.specialty || d.Department?.name,
        canEdit: own,
        weekly: d.DoctorSchedule.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
        exceptions: d.DoctorScheduleException.map((e) => ({ ...e, date: dateKey(e.date) })),
        reservations: d.Reservation.map((r) => ({
          id: r.id,
          reference: own ? r.reference : undefined,
          patientName: own ? r.Patient?.fullName : undefined,
          date: localDateStr(r.scheduledAt),
          time: localTimeStr(r.scheduledAt),
          status: r.status,
        })),
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    console.error('getSchedules error:', err);
    res.status(500).json({ success: false, message: 'Failed to load schedules.' });
  }
}

// ── PUT /api/schedules/:doctorId  body: { weekly: [{dayOfWeek,startTime,endTime}] } ──
export async function updateWeeklySchedule(req, res) {
  try {
    const { doctorId } = req.params;
    if (!(await canEdit(req, doctorId))) {
      return res.status(403).json({ success: false, message: 'You can only edit your own schedule.' });
    }
    const weekly = Array.isArray(req.body.weekly) ? req.body.weekly : null;
    const days = new Set();
    const invalid = !weekly || weekly.some((w) => {
      const bad = !Number.isInteger(w.dayOfWeek) || w.dayOfWeek < 0 || w.dayOfWeek > 6 ||
        days.has(w.dayOfWeek) || !validRange(w.startTime, w.endTime);
      days.add(w.dayOfWeek);
      return bad;
    });
    if (invalid) {
      return res.status(400).json({ success: false, message: 'Each working day needs a unique weekday and a valid start < end time (HH:MM).' });
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.doctorSchedule.deleteMany({ where: { doctorId } }),
      prisma.doctorSchedule.createMany({
        data: weekly.map((w) => ({ id: randomUUID(), doctorId, dayOfWeek: w.dayOfWeek, startTime: w.startTime, endTime: w.endTime, updatedAt: now })),
      }),
    ]);
    await logActivity(req.user.id, 'UPDATE_DOCTOR_SCHEDULE', doctorId, { weekly });

    // Existing reservations are never changed; conflicts are reported so staff can follow up.
    res.json({ success: true, message: 'Schedule saved.', conflicts: await findConflicts(doctorId) });
  } catch (err) {
    console.error('updateWeeklySchedule error:', err);
    res.status(500).json({ success: false, message: 'Failed to save schedule.' });
  }
}

// ── POST /api/schedules/:doctorId/exceptions  body: { date, isAvailable, startTime?, endTime?, reason? } ──
export async function upsertException(req, res) {
  try {
    const { doctorId } = req.params;
    if (!(await canEdit(req, doctorId))) {
      return res.status(403).json({ success: false, message: 'You can only edit your own schedule.' });
    }
    const { date, isAvailable = false, startTime, endTime, reason } = req.body;
    if (!DATE_RE.test(date || '') || (isAvailable && !validRange(startTime, endTime))) {
      return res.status(400).json({ success: false, message: 'A valid date is required; custom hours need start < end (HH:MM).' });
    }
    const fields = {
      isAvailable: !!isAvailable,
      startTime: isAvailable ? startTime : null,
      endTime: isAvailable ? endTime : null,
      reason: reason?.trim() || null,
    };
    const ex = await prisma.doctorScheduleException.upsert({
      where: { doctorId_date: { doctorId, date: toDbDate(date) } },
      update: fields,
      create: { id: randomUUID(), doctorId, date: toDbDate(date), ...fields },
    });
    await logActivity(req.user.id, 'UPSERT_SCHEDULE_EXCEPTION', doctorId, { date, ...fields });
    res.json({ success: true, data: { ...ex, date }, conflicts: await findConflicts(doctorId) });
  } catch (err) {
    console.error('upsertException error:', err);
    res.status(500).json({ success: false, message: 'Failed to save exception.' });
  }
}

// ── DELETE /api/schedules/:doctorId/exceptions/:date ─────────────────────────
export async function deleteException(req, res) {
  try {
    const { doctorId, date } = req.params;
    if (!(await canEdit(req, doctorId))) {
      return res.status(403).json({ success: false, message: 'You can only edit your own schedule.' });
    }
    if (!DATE_RE.test(date)) return res.status(400).json({ success: false, message: 'Invalid date.' });
    await prisma.doctorScheduleException.deleteMany({ where: { doctorId, date: toDbDate(date) } });
    await logActivity(req.user.id, 'DELETE_SCHEDULE_EXCEPTION', doctorId, { date });
    res.json({ success: true, conflicts: await findConflicts(doctorId) });
  } catch (err) {
    console.error('deleteException error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete exception.' });
  }
}

// ── GET /api/doctors/:id/availability?days=30 (public) ───────────────────────
export async function getDoctorAvailability(req, res) {
  try {
    const { id } = req.params;
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 90);
    const start = new Date();
    const dates = Array.from({ length: days }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return localDateStr(d);
    });
    const [weekly, exceptions, booked] = await Promise.all([
      prisma.doctorSchedule.findMany({ where: { doctorId: id } }),
      prisma.doctorScheduleException.findMany({
        where: { doctorId: id, date: { gte: toDbDate(dates[0]), lte: toDbDate(dates[dates.length - 1]) } },
      }),
      prisma.reservation.findMany({
        where: { doctorId: id, status: { in: ['BOOKED', 'CHECKED_IN'] }, scheduledAt: { gte: new Date(`${dates[0]}T00:00:00`) } },
        select: { scheduledAt: true },
      }),
    ]);
    // Times only (no patient data) so the public form can hide slots that are already taken.
    const taken = {};
    booked.forEach(({ scheduledAt }) => (taken[localDateStr(scheduledAt)] ||= []).push(localTimeStr(scheduledAt)));
    const data = dates
      .map((date) => ({ date, ...dayAvailability(date, weekly, exceptions), taken: taken[date] || [] }))
      .filter((d) => d.available);
    res.json({ success: true, data });
  } catch (err) {
    console.error('getDoctorAvailability error:', err);
    res.status(500).json({ success: false, message: 'Failed to load availability.' });
  }
}
