/**
 * Agenda Controller — staff daily agenda (one column per doctor) + check-in queue.
 *
 * Reservations and queue tickets are separate:
 *   booking  → Reservation + reference code (no ticket)
 *   check-in → QueueTicket + queue number   (checkInReservation, used by staff and the public check-in)
 * Appointment status is derived from Reservation.status + its ticket:
 *   BOOKED · CHECKED_IN · IN_CONSULT · COMPLETED · CANCELLED · NO_SHOW (stored as Reservation EXPIRED)
 * Start / complete consultation reuse PATCH /api/admin/queue/tickets/:id/status.
 * Mounted under /api/admin (ADMIN only).
 */

import prisma from '../db.js';
import { randomUUID } from 'crypto';
import { logActivity } from './adminController.js';
import { dayAvailability, localDateStr, localTimeStr } from './scheduleController.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MINUTES_PER_PATIENT = 12; // same per-patient estimate the patient-facing queue uses
const ARRIVED = ['WAITING', 'CALLED', 'IN_CONSULTATION'];

// Same convention as the rest of the queue code: serviceDay = server-local midnight.
const serviceDayOf = (d) => {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  return s;
};

export function appointmentStatus(r) {
  if (r.status === 'CANCELLED') return 'CANCELLED';
  if (r.status === 'EXPIRED') return 'NO_SHOW';
  if (r.status === 'CHECKED_IN') {
    const t = r.QueueTicket?.status;
    if (t === 'IN_CONSULTATION') return 'IN_CONSULT';
    if (t === 'COMPLETED') return 'COMPLETED';
    if (t === 'CANCELLED') return 'CANCELLED';
    return 'CHECKED_IN';
  }
  return 'BOOKED';
}

/**
 * Check a reservation in: marks it CHECKED_IN and assigns the queue number (idempotent).
 * Returns { ticket, reservation } or { code, message } for a rejected check-in.
 */
export async function checkInReservation(reservationId) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.reservation.findUnique({ where: { id: reservationId }, include: { QueueTicket: true } });
    if (!r) return { code: 404, message: 'Reservation not found.' };
    if (r.status === 'CANCELLED') return { code: 400, message: 'This reservation has been cancelled.' };
    if (r.status === 'EXPIRED') return { code: 400, message: 'This reservation has expired.' };
    if (r.status === 'CHECKED_IN' && r.QueueTicket) return { ticket: r.QueueTicket, reservation: r };

    const now = new Date();
    let ticket = r.QueueTicket;
    if (ticket) {
      // Ticket issued at booking time by the old flow: the patient enters the queue now.
      if (ticket.status === 'WAITING') {
        ticket = await tx.queueTicket.update({
          where: { id: ticket.id },
          data: { checkedInAt: now, queueEnteredAt: now, updatedAt: now },
        });
      }
    } else {
      const serviceDay = serviceDayOf(now);
      const counter = await tx.queueCounter.upsert({
        where: { doctorId_serviceDay: { doctorId: r.doctorId, serviceDay } },
        update: { lastNumber: { increment: 1 }, updatedAt: now },
        create: { doctorId: r.doctorId, serviceDay, lastNumber: 1, updatedAt: now },
      });
      ticket = await tx.queueTicket.create({
        data: {
          id: randomUUID(),
          doctorId: r.doctorId,
          patientId: r.patientId,
          reservationId: r.id,
          serviceDay,
          ticketNumber: counter.lastNumber,
          source: 'ONLINE_RESERVATION',
          status: 'WAITING',
          priority: 'STANDARD',
          checkedInAt: now,
          queueEnteredAt: now,
          updatedAt: now,
        },
      });
    }
    await tx.reservation.update({ where: { id: r.id }, data: { status: 'CHECKED_IN', checkedInAt: now, updatedAt: now } });
    return { ticket, reservation: r };
  });
}

export function emitCheckIn(io, { ticket, reservation, patientName }) {
  if (!io) return;
  const payload = {
    event: 'queue:patient_checked_in',
    ticketId: ticket.id,
    ticketNumber: ticket.ticketNumber,
    patientName,
    doctorId: reservation.doctorId,
    reference: reservation.reference,
    status: ticket.status,
  };
  io.to('room:admin').emit('queue:patient_checked_in', payload);
  io.to(`room:doctor:${reservation.doctorId}`).emit('queue:patient_checked_in', payload);
  io.to(`room:ticket:${ticket.id}`).emit('queue:patient_checked_in', payload);
  io.emit('queue_updated', { action: 'patient_checked_in', doctorId: reservation.doctorId, ticketId: ticket.id });
}

// ── GET /api/admin/agenda?date=YYYY-MM-DD ────────────────────────────────────
export async function getAgenda(req, res) {
  try {
    const today = localDateStr(new Date());
    const date = DATE_RE.test(req.query.date || '') ? req.query.date : today;
    const from = new Date(`${date}T00:00:00`); // local midnight
    const to = new Date(from);
    to.setDate(to.getDate() + 1);

    const [doctors, reservations, tickets] = await Promise.all([
      prisma.doctor.findMany({
        where: { isActive: true, User: { isActive: true } },
        orderBy: { createdAt: 'asc' },
        include: {
          User: { select: { fullName: true } },
          Department: { select: { name: true } },
          DoctorSchedule: true,
          DoctorScheduleException: { where: { date: new Date(`${date}T00:00:00Z`) } },
        },
      }),
      prisma.reservation.findMany({
        where: { scheduledAt: { gte: from, lt: to } },
        orderBy: { scheduledAt: 'asc' },
        include: {
          Patient: { select: { fullName: true, phone: true } },
          QueueTicket: { select: { ticketNumber: true, status: true } },
        },
      }),
      // Arrived patients only: walk-ins + reservations that have been checked in.
      prisma.queueTicket.findMany({
        where: {
          serviceDay: serviceDayOf(from),
          status: { in: ARRIVED },
          OR: [{ reservationId: null }, { Reservation: { status: 'CHECKED_IN' } }],
        },
        orderBy: [{ priority: 'desc' }, { ticketNumber: 'asc' }],
        include: {
          Patient: { select: { fullName: true, phone: true } },
          Reservation: { select: { scheduledAt: true, reference: true } },
        },
      }),
    ]);

    const names = Object.fromEntries(doctors.map((d) => [d.id, d.User?.fullName]));
    const cols = doctors.map((d) => {
      const h = dayAvailability(date, d.DoctorSchedule, d.DoctorScheduleException);
      return {
        id: d.id,
        fullName: d.User?.fullName,
        departmentName: d.Department?.name,
        specialty: d.specialty || d.Department?.name,
        hours: { available: h.available, start: h.start || null, end: h.end || null, reason: h.reason || null },
        appointments: reservations
          .filter((r) => r.doctorId === d.id)
          .map((r) => {
            const status = appointmentStatus(r);
            const time = localTimeStr(r.scheduledAt);
            return {
              id: r.id,
              reference: r.reference,
              time: time === '00:00' ? null : time, // null = legacy booking without a time
              patientName: r.Patient?.fullName,
              phone: r.Patient?.phone,
              status,
              ticketNumber: status === 'BOOKED' ? null : r.QueueTicket?.ticketNumber ?? null,
            };
          }),
      };
    });

    const queue = tickets.map((t) => {
      const time = t.Reservation ? localTimeStr(t.Reservation.scheduledAt) : null;
      return {
        id: t.id,
        ticketNumber: t.ticketNumber,
        status: t.status,
        patientName: t.Patient?.fullName,
        phone: t.Patient?.phone,
        doctorId: t.doctorId,
        doctorName: names[t.doctorId],
        scheduledTime: time === '00:00' ? null : time,
        isWalkIn: !t.reservationId,
        urgent: t.priority !== 'STANDARD',
        priorityReason: t.priorityReason,
        checkedInAt: t.checkedInAt,
      };
    });

    // Walk-in estimate = shortest current queue among doctors working that day.
    let walkIn = null;
    if (date === today) {
      cols.filter((c) => c.hours.available).forEach((c) => {
        const mins = queue.filter((t) => t.doctorId === c.id && t.status !== 'IN_CONSULTATION').length * MINUTES_PER_PATIENT;
        if (!walkIn || mins < walkIn.mins) walkIn = { mins, doctorName: c.fullName };
      });
    }

    res.json({ success: true, data: { date, doctors: cols, queue, walkIn } });
  } catch (err) {
    console.error('getAgenda error:', err);
    res.status(500).json({ success: false, message: 'Failed to load agenda.' });
  }
}

// ── PATCH /api/admin/agenda/reservations/:id  body: { action: check_in | cancel | no_show } ──
export async function updateAgendaReservation(req, res) {
  try {
    const { id } = req.params;
    const { action } = req.body;
    if (!['check_in', 'cancel', 'no_show'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid action.' });
    }
    const io = req.app.get('io');

    if (action === 'check_in') {
      const result = await checkInReservation(id);
      if (result.code) return res.status(result.code).json({ success: false, message: result.message });
      const patient = await prisma.patient.findUnique({ where: { id: result.reservation.patientId }, select: { fullName: true } });
      emitCheckIn(io, { ticket: result.ticket, reservation: result.reservation, patientName: patient?.fullName });
      await logActivity(req.user.id, 'RESERVATION_CHECK_IN', 'Reservation', id, { reference: result.reservation.reference, ticketNumber: result.ticket.ticketNumber });
      return res.json({ success: true, data: { ticketNumber: result.ticket.ticketNumber } });
    }

    const r = await prisma.reservation.findUnique({ where: { id } });
    if (!r) return res.status(404).json({ success: false, message: 'Reservation not found.' });
    if (r.status !== 'BOOKED') {
      return res.status(409).json({ success: false, message: 'Only appointments that are still booked can be cancelled or marked no-show.' });
    }
    if (action === 'no_show' && localDateStr(r.scheduledAt) > localDateStr(new Date())) {
      return res.status(400).json({ success: false, message: 'A future appointment cannot be marked as no-show.' });
    }
    const now = new Date();
    await prisma.$transaction([
      prisma.reservation.update({ where: { id }, data: { status: action === 'cancel' ? 'CANCELLED' : 'EXPIRED', updatedAt: now } }),
      // A ticket issued at booking time by the old flow must not linger in the queue.
      prisma.queueTicket.updateMany({ where: { reservationId: id, status: { in: ['WAITING', 'CALLED'] } }, data: { status: 'CANCELLED', updatedAt: now } }),
    ]);
    io?.emit('queue_updated', { action: `reservation_${action}`, doctorId: r.doctorId });
    // Dynamic import: pushService imports this file, so a static import would be circular.
    if (action === 'cancel') import('../services/pushService.js').then((m) => m.onReservationCancelled(id)).catch((e) => console.error('[Push] cancel notify failed:', e.message));
    await logActivity(req.user.id, `RESERVATION_${action.toUpperCase()}`, 'Reservation', id, { reference: r.reference });
    res.json({ success: true });
  } catch (err) {
    console.error('updateAgendaReservation error:', err);
    res.status(500).json({ success: false, message: 'Failed to update appointment.' });
  }
}
