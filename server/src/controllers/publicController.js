/**
 * Public Controller
 * Provides public read endpoints for patients:
 * - Departments
 * - Doctors (all or filtered by department)
 * - Booking appointments / reservations into PostgreSQL
 */

import prisma from '../db.js';
import { randomUUID } from 'crypto';
import { checkBookingSlot } from './scheduleController.js';
import { checkInReservation, emitCheckIn } from './agendaController.js';
import { saveFeedback } from './clinicalController.js';
import { samePhone } from './mobileController.js';
import { makeRateLimiter } from '../utils/rateLimit.js';

// A reference code alone is only 4 random digits — guessable. The phone used to book is the real secret,
// and failed attempts are rate-limited the same way the mobile /link endpoint already is.
const checkinRateLimited = makeRateLimiter(10, 15 * 60 * 1000);

// ── Get All Active Departments ────────────────────────────────────────────────
export async function getPublicDepartments(req, res) {
  try {
    const departments = await prisma.department.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: {
        Doctor: {
          where: { isActive: true },
          include: {
            User: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });

    const data = departments.map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description || 'Specialized clinical care and patient consultation.',
      icon: d.icon || 'Stethoscope',
      color: d.color || 'teal',
      doctorCount: d.Doctor?.length || 0,
      doctors: d.Doctor.map((doc) => ({
        id: doc.id,
        fullName: doc.User?.fullName,
        specialty: doc.specialty || d.name,
        experience: doc.experience || 5,
        isActive: doc.isActive,
      })),
    }));

    res.json({ success: true, data });
  } catch (err) {
    console.error('getPublicDepartments error:', err);
    res.status(500).json({ success: false, message: 'Failed to load departments.' });
  }
}

// ── Get All Active Doctors (with optional filters) ─────────────────────────────
export async function getPublicDoctors(req, res) {
  try {
    const { dept, search } = req.query;

    const where = {
      isActive: true,
      User: { isActive: true },
      Department: { isActive: true },
      ...(dept && { departmentId: dept }),
      ...(search && {
        OR: [
          { User: { fullName: { contains: search, mode: 'insensitive' } } },
          { specialty: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const doctors = await prisma.doctor.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        User: { select: { id: true, fullName: true, email: true } },
        Department: { select: { id: true, name: true, description: true } },
      },
    });

    const data = doctors.map((doc) => ({
      id: doc.id,
      userId: doc.userId,
      name: doc.User?.fullName,
      fullName: doc.User?.fullName,
      email: doc.User?.email,
      departmentId: doc.departmentId,
      departmentName: doc.Department?.name,
      specialty: doc.specialty || doc.Department?.name || 'General Medicine',
      specialization: doc.specialty || doc.Department?.name || 'General Medicine',
      experience: doc.experience ?? 5,
      description: doc.description || `Specialist in ${doc.Department?.name || 'Healthcare'} at MediQueue.`,
      profileImage: doc.profileImage || null,
      isAvailable: doc.isActive,
      dailyCapacity: doc.dailyCapacity ?? 20,
      rating: 4.9,
      patientsToday: 0,
    }));

    res.json({ success: true, data });
  } catch (err) {
    console.error('getPublicDoctors error:', err);
    res.status(500).json({ success: false, message: 'Failed to load doctors.' });
  }
}

// ── Get Single Doctor by ID ───────────────────────────────────────────────────
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPublicDoctorById(req, res) {
  try {
    const { id } = req.params;
    if (!UUID_RE.test(id)) return res.status(404).json({ success: false, message: 'Doctor not found.' });
    const doc = await prisma.doctor.findUnique({
      where: { id },
      include: {
        User: { select: { id: true, fullName: true, email: true } },
        Department: { select: { id: true, name: true, description: true } },
      },
    });

    if (!doc || !doc.isActive) {
      return res.status(404).json({ success: false, message: 'Doctor not found or inactive.' });
    }

    const data = {
      id: doc.id,
      userId: doc.userId,
      name: doc.User?.fullName,
      fullName: doc.User?.fullName,
      email: doc.User?.email,
      departmentId: doc.departmentId,
      departmentName: doc.Department?.name,
      specialty: doc.specialty || doc.Department?.name,
      specialization: doc.specialty || doc.Department?.name,
      experience: doc.experience ?? 5,
      description: doc.description || `Specialist at MediQueue.`,
      profileImage: doc.profileImage || null,
      isAvailable: doc.isActive,
      rating: 4.9,
    };

    res.json({ success: true, data });
  } catch (err) {
    console.error('getPublicDoctorById error:', err);
    res.status(500).json({ success: false, message: 'Failed to load doctor profile.' });
  }
}

// ── Create Online Reservation (Stored in PostgreSQL) ──────────────────────────
export async function createReservation(req, res) {
  try {
    const { doctorId, departmentId, date, time, fullName, phone, nationalId, notes } = req.body;

    if (!doctorId || !fullName?.trim() || !phone?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Doctor, patient full name, and phone number are required.',
      });
    }

    if (!/^\d{8}$/.test(phone.trim())) {
      return res.status(400).json({ success: false, message: 'Phone number must be exactly 8 digits.' });
    }

    // Verify doctor exists and is active
    const doctor = await prisma.doctor.findUnique({
      where: { id: doctorId },
      include: {
        User: { select: { fullName: true } },
        Department: { select: { id: true, name: true } },
      },
    });

    if (!doctor || !doctor.isActive) {
      return res.status(400).json({
        success: false,
        message: 'The selected doctor is currently inactive or unavailable for booking.',
      });
    }

    // Enforce doctor availability (working days, hours, exceptions) on the server.
    const slotError = await checkBookingSlot(doctor.id, date, time);
    if (slotError) return res.status(400).json({ success: false, message: slotError });

    const scheduledDate = new Date(`${date}T${time}:00`); // server-local time
    const now = new Date();

    // Generate unique human-readable reference code: MQ-YYYY-XXXX
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const reference = `MQ-${now.getFullYear()}-${randomSuffix}`;

    // A booking is only a reservation + reference code; the queue number is assigned at check-in.
    // The advisory lock serialises bookings per doctor, so two requests can never take the same slot.
    const reservation = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;
      const taken = await tx.reservation.findFirst({
        where: { doctorId: doctor.id, scheduledAt: scheduledDate, status: { in: ['BOOKED', 'CHECKED_IN'] } },
        select: { id: true },
      });
      if (taken) return null;

      let patient = await tx.patient.findFirst({ where: { phone: phone.trim() } });
      if (!patient) {
        patient = await tx.patient.create({
          data: { id: randomUUID(), fullName: fullName.trim(), phone: phone.trim(), updatedAt: now },
        });
      }
      return tx.reservation.create({
        data: {
          id: randomUUID(),
          reference,
          patientId: patient.id,
          doctorId: doctor.id,
          scheduledAt: scheduledDate,
          status: 'BOOKED',
          updatedAt: now,
        },
        include: { Patient: { select: { fullName: true, phone: true } } },
      });
    });

    if (!reservation) {
      return res.status(409).json({
        success: false,
        message: 'That time slot is already booked. Please choose another time.',
      });
    }

    // Notify staff dashboards (agenda / queue monitor reload on these events)
    const io = req.app.get('io');
    if (io) {
      io.to('room:admin').emit('reservation:created', {
        event: 'reservation:created',
        reservationId: reservation.id,
        reference: reservation.reference,
        patientName: reservation.Patient.fullName,
        doctorId: doctor.id,
        doctorName: doctor.User?.fullName,
        departmentId: doctor.departmentId,
        departmentName: doctor.Department?.name,
        status: 'BOOKED',
        scheduledAt: scheduledDate,
      });
      io.emit('reservation_created', {
        reference: reservation.reference,
        doctorId: doctor.id,
        departmentId: doctor.departmentId,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Reservation booked successfully.',
      data: {
        id: reservation.id,
        refCode: reservation.reference,
        reference: reservation.reference,
        status: 'BOOKED',
        doctorName: doctor.User?.fullName,
        departmentName: doctor.Department?.name,
        date,
        time,
        patientName: reservation.Patient.fullName,
      },
    });
  } catch (err) {
    console.error('createReservation error:', err);
    res.status(500).json({ success: false, message: 'Failed to create reservation in database.' });
  }
}

// ── Check In by Reference Code ─────────────────────────────────────────────────
// Patient arrives at hospital, enters their MQ-XXXX-XXXX code.
// Marks the Reservation CHECKED_IN and assigns the queue number (ticket) — see agendaController.
export async function checkInByReference(req, res) {
  try {
    if (checkinRateLimited(req.ip)) {
      return res.status(429).json({ success: false, message: 'Too many attempts. Please try again in 15 minutes.' });
    }
    const { reference, phone } = req.body;

    if (!reference?.trim() || !phone?.trim()) {
      return res.status(400).json({ success: false, message: 'Reference code and phone number are required.' });
    }

    const reservation = await prisma.reservation.findUnique({
      where: { reference: reference.trim().toUpperCase() },
      include: {
        Patient: { select: { fullName: true, phone: true } },
        Doctor: {
          include: {
            User: { select: { fullName: true } },
            Department: { select: { id: true, name: true } },
          },
        },
      },
    });

    // Same answer for "unknown code" and "wrong phone" so codes (only 4 random digits) can't be probed.
    if (!reservation || !samePhone(reservation.Patient?.phone, phone)) {
      return res.status(404).json({ success: false, message: 'No booking matches this code and phone number.' });
    }

    const result = await checkInReservation(reservation.id);
    if (result.code) return res.status(result.code).json({ success: false, message: result.message });
    const { ticket } = result;

    // Count how many tickets are ahead of this one (WAITING or CALLED)
    const [waitingAhead, totalToday] = await Promise.all([
      prisma.queueTicket.count({
        where: {
          doctorId: reservation.doctorId,
          serviceDay: ticket.serviceDay,
          status: { in: ['WAITING', 'CALLED'] },
          ticketNumber: { lt: ticket.ticketNumber },
        },
      }),
      prisma.queueTicket.count({
        where: {
          doctorId: reservation.doctorId,
          serviceDay: ticket.serviceDay,
          status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
        },
      }),
    ]);

    emitCheckIn(req.app.get('io'), { ticket, reservation, patientName: reservation.Patient?.fullName });

    res.json({
      success: true,
      message: 'Check-in successful!',
      data: {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        status: ticket.status,
        position: waitingAhead + 1,
        total: totalToday,
        estWaitMins: Math.max(5, waitingAhead * 12), // rough estimate: 12 min/patient
        checkedInAt: new Date(ticket.checkedInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        doctorName: reservation.Doctor?.User?.fullName,
        departmentName: reservation.Doctor?.Department?.name,
        departmentId: reservation.Doctor?.Department?.id,
        patientName: reservation.Patient?.fullName,
        reference: reservation.reference,
      },
    });
  } catch (err) {
    console.error('checkInByReference error:', err);
    res.status(500).json({ success: false, message: 'Failed to process check-in.' });
  }
}

// ── Get Live Queue Status for a Ticket ────────────────────────────────────────
export async function getTicketStatus(req, res) {
  try {
    const { ticketId } = req.params;

    const ticket = await prisma.queueTicket.findUnique({
      where: { id: ticketId },
      include: {
        Patient: { select: { fullName: true } },
        Doctor: {
          include: {
            User: { select: { fullName: true } },
            Department: { select: { name: true } },
          },
        },
        Reservation: { select: { reference: true } },
        Consultation: { select: { id: true, startedAt: true, completedAt: true } },
      },
    });

    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found.' });
    }
    const feedbackGiven = ticket.Consultation ? (await prisma.feedback.count({ where: { consultationId: ticket.Consultation.id } })) > 0 : false;

    const serviceDay = ticket.serviceDay;

    // Count tickets ahead
    const [waitingAhead, totalActive] = await Promise.all([
      prisma.queueTicket.count({
        where: {
          doctorId: ticket.doctorId,
          serviceDay,
          status: { in: ['WAITING', 'CALLED'] },
          ticketNumber: { lt: ticket.ticketNumber },
        },
      }),
      prisma.queueTicket.count({
        where: {
          doctorId: ticket.doctorId,
          serviceDay,
          status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
        },
      }),
    ]);

    // Get all tickets in queue for this doctor (public-safe — only ticket numbers + status, no patient names)
    const queueList = await prisma.queueTicket.findMany({
      where: {
        doctorId: ticket.doctorId,
        serviceDay,
        status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
      },
      orderBy: [{ priority: 'desc' }, { ticketNumber: 'asc' }],
      select: { ticketNumber: true, status: true, id: true },
    });

    res.json({
      success: true,
      data: {
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        status: ticket.status,
        position: waitingAhead + 1,
        total: totalActive,
        estWaitMins: Math.max(0, waitingAhead * 12),
        checkedInAt: ticket.checkedInAt,
        calledAt: ticket.calledAt,
        completedAt: ticket.completedAt,
        doctorName: ticket.Doctor?.User?.fullName,
        departmentName: ticket.Doctor?.Department?.name,
        reference: ticket.Reservation?.reference,
        urgent: ticket.priority !== 'STANDARD',
        feedbackGiven,
        consultation: ticket.Consultation
          ? { startedAt: ticket.Consultation.startedAt, completedAt: ticket.Consultation.completedAt }
          : null,
        queueList: queueList.map(q => ({
          ticketNumber: q.ticketNumber,
          status: q.status,
          isMe: q.id === ticket.id,
        })),
      },
    });
  } catch (err) {
    console.error('getTicketStatus error:', err);
    res.status(500).json({ success: false, message: 'Failed to load ticket status.' });
  }
}

// ── POST /api/queue/ticket/:ticketId/feedback  { consultationRating, waitingRating, comment } ──
// The ticket id is an unguessable UUID, the same credential the public status page already uses.
export async function submitTicketFeedback(req, res) {
  try {
    const t = await prisma.queueTicket.findUnique({ where: { id: req.params.ticketId }, select: { patientId: true } });
    if (!t) return res.status(404).json({ success: false, message: 'Ticket not found.' });
    const r = await saveFeedback(req.params.ticketId, t.patientId, req.body);
    if (r.code) return res.status(r.code).json({ success: false, message: r.message });
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('submitTicketFeedback error:', err);
    res.status(500).json({ success: false, message: 'Failed to save feedback.' });
  }
}
