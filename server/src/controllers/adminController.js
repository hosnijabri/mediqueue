/**
 * Admin Controller
 * Handles all admin dashboard API endpoints.
 * All data comes from real PostgreSQL via Prisma ORM.
 */

import prisma from '../db.js';
import { onTicketStatusChanged } from '../services/pushService.js';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';

// ── Helper: log admin activity ───────────────────────────────────────────────
export async function logActivity(actorUserId, action, entityType = null, entityId = null, details = null) {
  try {
    await prisma.activityLog.create({
      data: {
        id: randomUUID(),
        action,
        entityType,
        entityId,
        actorUserId,
        details,
      },
    });
  } catch (err) {
    console.error('Failed to write activity log:', err);
  }
}

// ── Dashboard Overview ────────────────────────────────────────────────────────
export async function getDashboard(req, res) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [
      totalPatients,
      totalDoctors,
      totalDepartments,
      totalReceptionists,
      patientsToday,
      checkedInToday,
      waitingNow,
      inConsultationNow,
      completedToday,
      cancelledToday,
    ] = await Promise.all([
      prisma.patient.count(),
      prisma.doctor.count({ where: { isActive: true } }),
      prisma.department.count({ where: { isActive: true } }),
      prisma.user.count({ where: { role: 'RECEPTIONIST', isActive: true } }),
      prisma.patient.count({ where: { createdAt: { gte: today, lt: tomorrow } } }),
      prisma.queueTicket.count({ where: { checkedInAt: { gte: today, lt: tomorrow } } }),
      prisma.queueTicket.count({ where: { status: 'WAITING' } }),
      prisma.queueTicket.count({ where: { status: 'IN_CONSULTATION' } }),
      prisma.queueTicket.count({ where: { status: 'COMPLETED', completedAt: { gte: today, lt: tomorrow } } }),
      prisma.queueTicket.count({ where: { status: 'CANCELLED', updatedAt: { gte: today, lt: tomorrow } } }),
    ]);

    res.json({
      success: true,
      data: {
        totalPatients,
        totalDoctors,
        totalDepartments,
        totalReceptionists,
        patientsToday,
        checkedInToday,
        waitingNow,
        inConsultationNow,
        completedToday,
        cancelledToday,
      },
    });
  } catch (err) {
    console.error('getDashboard error:', err);
    res.status(500).json({ success: false, message: 'Failed to load dashboard data.' });
  }
}

// ── Statistics & Analytics ────────────────────────────────────────────────────
export async function getStatistics(req, res) {
  try {
    const { period = '7d' } = req.query;
    const now = new Date();
    let startDate;
    if (period === 'today') { startDate = new Date(now.setHours(0, 0, 0, 0)); }
    else if (period === '7d') { startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); }
    else if (period === '30d') { startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); }
    else { startDate = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000); } // 12mo

    // Patient registrations over time
    const patientRegistrations = await prisma.$queryRaw`
      SELECT DATE("createdAt") as date, COUNT(*)::int as count
      FROM "Patient"
      WHERE "createdAt" >= ${startDate}
      GROUP BY DATE("createdAt")
      ORDER BY date ASC
    `;

    // Queue tickets by status
    const ticketsByStatus = await prisma.queueTicket.groupBy({
      by: ['status'],
      where: { createdAt: { gte: startDate } },
      _count: { id: true },
    });

    // Patients per department
    const patientsByDept = await prisma.$queryRaw`
      SELECT d.name as department, COUNT(DISTINCT qt."patientId")::int as count
      FROM "Department" d
      LEFT JOIN "Doctor" doc ON doc."departmentId" = d.id
      LEFT JOIN "QueueTicket" qt ON qt."doctorId" = doc.id AND qt."createdAt" >= ${startDate}
      WHERE d."isActive" = true
      GROUP BY d.name
      ORDER BY count DESC
    `;

    // Doctors with most consultations
    const doctorStats = await prisma.$queryRaw`
      SELECT u."fullName" as doctor, COUNT(c.id)::int as consultations
      FROM "User" u
      JOIN "Doctor" d ON d."userId" = u.id
      LEFT JOIN "Consultation" c ON c."doctorId" = d.id AND c."createdAt" >= ${startDate}
      GROUP BY u."fullName"
      ORDER BY consultations DESC
      LIMIT 10
    `;

    // Queue tickets per day
    const dailyQueue = await prisma.$queryRaw`
      SELECT DATE("createdAt") as date, COUNT(*)::int as total,
             SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END)::int as completed,
             SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END)::int as cancelled
      FROM "QueueTicket"
      WHERE "createdAt" >= ${startDate}
      GROUP BY DATE("createdAt")
      ORDER BY date ASC
    `;

    res.json({
      success: true,
      data: {
        period,
        patientRegistrations,
        ticketsByStatus: ticketsByStatus.map(t => ({ status: t.status, count: t._count.id })),
        patientsByDept,
        doctorStats,
        dailyQueue,
      },
    });
  } catch (err) {
    console.error('getStatistics error:', err);
    res.status(500).json({ success: false, message: 'Failed to load statistics.' });
  }
}

// ── Departments ───────────────────────────────────────────────────────────────
export async function getDepartments(req, res) {
  try {
    const departments = await prisma.department.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { Doctor: { where: { isActive: true } } } },
      },
    });
    res.json({ success: true, data: departments });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load departments.' });
  }
}

export async function createDepartment(req, res) {
  try {
    const { name, description, icon, color } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Department name is required.' });

    const dept = await prisma.department.create({
      data: {
        id: randomUUID(),
        name,
        description: description || null,
        icon: icon || 'Stethoscope',
        color: color || 'teal',
        updatedAt: new Date(),
      },
    });

    await logActivity(req.user.id, 'CREATE_DEPARTMENT', 'Department', dept.id, { name });

    const io = req.app.get('io');
    if (io) io.emit('department_changed', { action: 'created', departmentId: dept.id });

    res.status(201).json({ success: true, data: dept });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ success: false, message: 'Department name already exists.' });
    res.status(500).json({ success: false, message: 'Failed to create department.' });
  }
}

export async function updateDepartment(req, res) {
  try {
    const { id } = req.params;
    const { name, description, icon, color, isActive } = req.body;

    const dept = await prisma.department.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(icon !== undefined && { icon }),
        ...(color !== undefined && { color }),
        ...(isActive !== undefined && { isActive }),
        updatedAt: new Date(),
      },
    });

    await logActivity(req.user.id, 'UPDATE_DEPARTMENT', 'Department', id, { name, isActive });

    const io = req.app.get('io');
    if (io) io.emit('department_changed', { action: 'updated', departmentId: id });

    res.json({ success: true, data: dept });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ success: false, message: 'Department not found.' });
    res.status(500).json({ success: false, message: 'Failed to update department.' });
  }
}

export async function deleteDepartment(req, res) {
  try {
    const { id } = req.params;
    // Soft delete — just deactivate
    await prisma.department.update({ where: { id }, data: { isActive: false, updatedAt: new Date() } });
    await logActivity(req.user.id, 'DEACTIVATE_DEPARTMENT', 'Department', id);

    const io = req.app.get('io');
    if (io) io.emit('department_changed', { action: 'deactivated', departmentId: id });

    res.json({ success: true, message: 'Department deactivated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to deactivate department.' });
  }
}

// ── Doctors ───────────────────────────────────────────────────────────────────
export async function getDoctors(req, res) {
  try {
    const doctors = await prisma.doctor.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        User: { select: { id: true, email: true, fullName: true, isActive: true, createdAt: true } },
        Department: { select: { id: true, name: true } },
        _count: { select: { QueueTicket: true, Consultation: true } },
      },
    });
    res.json({ success: true, data: doctors });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load doctors.' });
  }
}

export async function createDoctor(req, res) {
  try {
    const {
      email, fullName, password, departmentId,
      specialty, experience, description, dailyCapacity
    } = req.body;

    if (!email || !fullName || !password || !departmentId) {
      return res.status(400).json({ success: false, message: 'email, fullName, password, and departmentId are required.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = randomUUID();
    const doctorId = randomUUID();
    const now = new Date();

    const [user, doctor] = await prisma.$transaction([
      prisma.user.create({
        data: { id: userId, email, passwordHash, fullName, role: 'DOCTOR', updatedAt: now },
      }),
      prisma.doctor.create({
        data: {
          id: doctorId,
          userId,
          departmentId,
          specialty: specialty || null,
          experience: experience ? parseInt(experience, 10) : 5,
          description: description || null,
          dailyCapacity: dailyCapacity ? parseInt(dailyCapacity, 10) : 20,
          updatedAt: now,
        },
      }),
    ]);

    await logActivity(req.user.id, 'CREATE_DOCTOR', 'User', userId, { email, fullName, departmentId });

    // Notify connected clients via Socket.IO
    const io = req.app.get('io');
    if (io) {
      io.emit('doctor_changed', { action: 'created', doctorId });
    }

    res.status(201).json({ success: true, data: { user, doctor } });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ success: false, message: 'Email already in use.' });
    console.error('createDoctor error:', err);
    res.status(500).json({ success: false, message: 'Failed to create doctor.' });
  }
}

export async function updateDoctor(req, res) {
  try {
    const { id } = req.params; // doctor id
    const {
      fullName, email, departmentId, isActive,
      specialty, experience, description, dailyCapacity
    } = req.body;

    const doctor = await prisma.doctor.findUnique({ where: { id }, include: { User: true } });
    if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found.' });

    const now = new Date();
    await prisma.$transaction([
      prisma.user.update({
        where: { id: doctor.userId },
        data: {
          ...(fullName && { fullName }),
          ...(email && { email }),
          ...(isActive !== undefined && { isActive }),
          updatedAt: now,
        },
      }),
      prisma.doctor.update({
        where: { id },
        data: {
          ...(departmentId && { departmentId }),
          ...(specialty !== undefined && { specialty }),
          ...(experience !== undefined && { experience: parseInt(experience, 10) }),
          ...(description !== undefined && { description }),
          ...(dailyCapacity !== undefined && { dailyCapacity: parseInt(dailyCapacity, 10) }),
          ...(isActive !== undefined && { isActive }),
          updatedAt: now,
        },
      }),
    ]);

    await logActivity(req.user.id, 'UPDATE_DOCTOR', 'Doctor', id, { fullName, departmentId, isActive });

    // Notify connected clients via Socket.IO
    const io = req.app.get('io');
    if (io) {
      io.emit('doctor_changed', { action: 'updated', doctorId: id });
    }

    res.json({ success: true, message: 'Doctor updated.' });
  } catch (err) {
    console.error('updateDoctor error:', err);
    res.status(500).json({ success: false, message: 'Failed to update doctor.' });
  }
}

// ── Patients ──────────────────────────────────────────────────────────────────
export async function getPatients(req, res) {
  try {
    const { search = '', page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where = search
      ? {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search } },
            { User: { email: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {};

    const [patients, total] = await Promise.all([
      prisma.patient.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          User: { select: { id: true, email: true, isActive: true } },
          Reservation: {
            take: 5,
            orderBy: { createdAt: 'desc' },
            include: {
              Doctor: {
                select: {
                  User: { select: { fullName: true } },
                  Department: { select: { name: true } },
                },
              },
            },
          },
          QueueTicket: {
            take: 5,
            orderBy: { createdAt: 'desc' },
            include: {
              Doctor: {
                select: {
                  User: { select: { fullName: true } },
                },
              },
            },
          },
          _count: { select: { Reservation: true, QueueTicket: true } },
        },
      }),
      prisma.patient.count({ where }),
    ]);

    res.json({ success: true, data: patients, meta: { total, page: Number(page), limit: Number(limit) } });
  } catch (err) {
    console.error('getPatients error:', err);
    res.status(500).json({ success: false, message: 'Failed to load patients.' });
  }
}

export async function getPatientDetails(req, res) {
  try {
    const { id } = req.params;
    const patient = await prisma.patient.findUnique({
      where: { id },
      include: {
        User: { select: { id: true, email: true, isActive: true, createdAt: true } },
        Reservation: {
          orderBy: { createdAt: 'desc' },
          include: {
            Doctor: {
              include: {
                User: { select: { fullName: true } },
                Department: { select: { name: true } },
              },
            },
          },
        },
        QueueTicket: {
          orderBy: { createdAt: 'desc' },
          include: {
            Doctor: {
              include: {
                User: { select: { fullName: true } },
                Department: { select: { name: true } },
              },
            },
            Consultation: true,
          },
        },
      },
    });

    if (!patient) return res.status(404).json({ success: false, message: 'Patient not found.' });

    res.json({ success: true, data: patient });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load patient details.' });
  }
}

export async function createPatient(req, res) {
  try {
    const { fullName, phone, email } = req.body;
    if (!fullName?.trim() || !phone?.trim()) {
      return res.status(400).json({ success: false, message: 'Full name and phone are required.' });
    }

    const now = new Date();
    let userId = null;

    if (email?.trim()) {
      // Check if email already exists
      const existingUser = await prisma.user.findUnique({ where: { email: email.trim() } });
      if (existingUser) {
        userId = existingUser.id;
      }
    }

    const patient = await prisma.patient.create({
      data: {
        id: randomUUID(),
        fullName: fullName.trim(),
        phone: phone.trim(),
        userId,
        updatedAt: now,
      },
      include: {
        User: { select: { email: true } },
        _count: { select: { Reservation: true, QueueTicket: true } },
      },
    });

    await logActivity(req.user.id, 'CREATE_PATIENT', 'Patient', patient.id, { fullName, phone });
    res.status(201).json({ success: true, data: patient });
  } catch (err) {
    console.error('createPatient error:', err);
    res.status(500).json({ success: false, message: 'Failed to create patient.' });
  }
}

export async function updatePatient(req, res) {
  try {
    const { id } = req.params;
    const { fullName, phone } = req.body;

    const patient = await prisma.patient.update({
      where: { id },
      data: {
        ...(fullName && { fullName: fullName.trim() }),
        ...(phone && { phone: phone.trim() }),
        updatedAt: new Date(),
      },
      include: {
        User: { select: { email: true } },
        _count: { select: { Reservation: true, QueueTicket: true } },
      },
    });

    await logActivity(req.user.id, 'UPDATE_PATIENT', 'Patient', id, { fullName, phone });
    res.json({ success: true, data: patient });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update patient.' });
  }
}

export async function deletePatient(req, res) {
  try {
    const { id } = req.params;
    await prisma.patient.delete({ where: { id } });
    await logActivity(req.user.id, 'DELETE_PATIENT', 'Patient', id);
    res.json({ success: true, message: 'Patient removed.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Cannot delete patient with active records.' });
  }
}

// ── Staff ─────────────────────────────────────────────────────────────────────
export async function getStaff(req, res) {
  try {
    const staff = await prisma.user.findMany({
      where: { role: { in: ['RECEPTIONIST', 'DOCTOR', 'ADMIN'] } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, email: true, fullName: true, role: true, isActive: true, createdAt: true,
        Doctor: { select: { id: true, Department: { select: { name: true } } } },
      },
    });
    res.json({ success: true, data: staff });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load staff.' });
  }
}

export async function createStaff(req, res) {
  try {
    const { email, fullName, password, role } = req.body;
    const allowedRoles = ['RECEPTIONIST', 'ADMIN'];
    if (!email || !fullName || !password || !role) {
      return res.status(400).json({ success: false, message: 'email, fullName, password, and role are required.' });
    }
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role. Use RECEPTIONIST or ADMIN.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { id: randomUUID(), email, passwordHash, fullName, role, updatedAt: new Date() },
      select: { id: true, email: true, fullName: true, role: true, isActive: true, createdAt: true },
    });

    await logActivity(req.user.id, 'CREATE_STAFF', 'User', user.id, { email, fullName, role });
    res.status(201).json({ success: true, data: user });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ success: false, message: 'Email already in use.' });
    res.status(500).json({ success: false, message: 'Failed to create staff member.' });
  }
}

export async function toggleStaffActive(req, res) {
  try {
    const { id } = req.params;
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive, updatedAt: new Date() },
      select: { id: true, isActive: true },
    });

    await logActivity(req.user.id, updated.isActive ? 'ACTIVATE_ACCOUNT' : 'DEACTIVATE_ACCOUNT', 'User', id);
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update account status.' });
  }
}

// ── Activity Logs ─────────────────────────────────────────────────────────────
export async function getActivityLogs(req, res) {
  try {
    const { page = 1, limit = 30 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: { Actor: { select: { fullName: true, email: true, role: true } } },
      }),
      prisma.activityLog.count(),
    ]);

    res.json({ success: true, data: logs, meta: { total, page: Number(page), limit: Number(limit) } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load activity logs.' });
  }
}

// ── Queue Monitor ─────────────────────────────────────────────────────────────
export async function getQueueMonitor(req, res) {
  try {
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();
    targetDate.setHours(0, 0, 0, 0);

    const queues = await prisma.doctor.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      include: {
        User: { select: { fullName: true, email: true } },
        Department: { select: { id: true, name: true } },
        QueueTicket: {
          where: {
            serviceDay: targetDate,
          },
          orderBy: [
            { priority: 'desc' },
            { ticketNumber: 'asc' },
          ],
          include: {
            Patient: { select: { id: true, fullName: true, phone: true } },
            Reservation: { select: { reference: true, scheduledAt: true, status: true } },
            Consultation: { select: { id: true, startedAt: true, completedAt: true } },
          },
        },
      },
    });

    // Compute summary stats across all doctors for this day
    let totalTickets = 0;
    let waitingCount = 0;
    let inConsultCount = 0;
    let completedCount = 0;
    let cancelledCount = 0;

    queues.forEach((q) => {
      q.QueueTicket.forEach((t) => {
        totalTickets++;
        if (t.status === 'WAITING' || t.status === 'CALLED') waitingCount++;
        else if (t.status === 'IN_CONSULTATION') inConsultCount++;
        else if (t.status === 'COMPLETED') completedCount++;
        else if (t.status === 'CANCELLED') cancelledCount++;
      });
    });

    res.json({
      success: true,
      data: queues,
      meta: {
        date: targetDate.toISOString().split('T')[0],
        totalTickets,
        waitingCount,
        inConsultCount,
        completedCount,
        cancelledCount,
      },
    });
  } catch (err) {
    console.error('getQueueMonitor error:', err);
    res.status(500).json({ success: false, message: 'Failed to load queue data.' });
  }
}

// ── Update Ticket Status (Waiting -> Called -> In Consultation -> Completed / Cancelled) ──
export async function updateQueueTicketStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowed = ['WAITING', 'CALLED', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED'];

    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid ticket status.' });
    }

    const ticket = await prisma.queueTicket.findUnique({
      where: { id },
      include: {
        Consultation: true,
        Doctor: { include: { User: { select: { fullName: true } } } },
        Patient: { select: { fullName: true } },
      },
    });

    if (!ticket) return res.status(404).json({ success: false, message: 'Queue ticket not found.' });

    const now = new Date();
    const updateData = { status, updatedAt: now };

    if (status === 'CALLED') {
      updateData.calledAt = now;
    } else if (status === 'IN_CONSULTATION') {
      if (!ticket.calledAt) updateData.calledAt = now;
      if (!ticket.Consultation) {
        await prisma.consultation.create({
          data: {
            id: randomUUID(),
            ticketId: ticket.id,
            doctorId: ticket.doctorId,
            startedAt: now,
          },
        });
      }
    } else if (status === 'COMPLETED') {
      updateData.completedAt = now;
      if (!ticket.Consultation) {
        // Completed straight from the queue: still record the consultation so notes/feedback can attach.
        await prisma.consultation.create({ data: { id: randomUUID(), ticketId: ticket.id, doctorId: ticket.doctorId, startedAt: now, completedAt: now } });
      } else if (!ticket.Consultation.completedAt) {
        await prisma.consultation.update({
          where: { ticketId: ticket.id },
          data: { completedAt: now },
        });
      }
    }

    const updated = await prisma.queueTicket.update({
      where: { id },
      data: updateData,
      include: {
        Patient: { select: { fullName: true, phone: true } },
        Reservation: { select: { reference: true } },
        Consultation: true,
      },
    });

    const io = req.app.get('io');
    if (io) {
      // Determine the specific named event
      let eventName = 'queue:updated';
      if (status === 'CALLED')          eventName = 'queue:patient_called';
      else if (status === 'IN_CONSULTATION') eventName = 'consultation:started';
      else if (status === 'COMPLETED')  eventName = 'consultation:completed';

      const payload = {
        ticketId:    updated.id,
        ticketNumber: ticket.ticketNumber,
        doctorId:    updated.doctorId,
        status:      updated.status,
        patientName: updated.Patient?.fullName,
        reference:   updated.Reservation?.reference || null,
        updatedAt:   updated.updatedAt,
      };

      // Emit named event to admin room, doctor room, and ticket room
      io.to('room:admin').emit(eventName, payload);
      io.to(`room:doctor:${updated.doctorId}`).emit(eventName, payload);
      io.to(`room:ticket:${updated.id}`).emit('queue:updated', payload);

      // Emit generic queue:updated to all three rooms
      io.to('room:admin').emit('queue:updated', { action: 'status_changed', ...payload });
      io.to(`room:doctor:${updated.doctorId}`).emit('queue:updated', { action: 'status_changed', ...payload });

      // Legacy broadcast so existing pages (which listen to queue_updated) still work
      io.emit('queue_updated', {
        action: 'status_changed',
        ticketId: updated.id,
        doctorId: updated.doctorId,
        status: updated.status,
      });

      // Send notification to patient's ticket room
      if (status === 'CALLED' || status === 'IN_CONSULTATION' || status === 'COMPLETED') {
        io.to(`room:ticket:${updated.id}`).emit('notification:new', {
          type: status === 'CALLED' ? 'PATIENT_CALLED' : status === 'IN_CONSULTATION' ? 'CONSULTATION_STARTED' : 'CONSULTATION_COMPLETED',
          ticketId: updated.id,
          ticketNumber: ticket.ticketNumber,
          status: updated.status,
          message: status === 'CALLED'
            ? `Ticket #${ticket.ticketNumber} — You have been called! Please proceed to the consultation room.`
            : status === 'IN_CONSULTATION'
            ? `Ticket #${ticket.ticketNumber} — Your consultation has started.`
            : `Ticket #${ticket.ticketNumber} — Your consultation is complete. Thank you!`,
        });
      }
    }

    // Push to the patient's mobile app (fire-and-forget; no-op if they don't use it)
    onTicketStatusChanged(updated, ticket.status, ticket.Doctor?.User?.fullName).catch((e) => console.error('[Push]', e));

    await logActivity(req.user.id, `QUEUE_STATUS_${status}`, 'QueueTicket', id, {
      ticketNumber: ticket.ticketNumber,
      patient: ticket.Patient?.fullName,
      doctor: ticket.Doctor?.User?.fullName,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('updateQueueTicketStatus error:', err);
    res.status(500).json({ success: false, message: 'Failed to update queue ticket.' });
  }
}

// ── Create Walk-In Ticket Directly from Admin ─────────────────────────────────
export async function createWalkInTicket(req, res) {
  try {
    const { doctorId, patientName, patientPhone, priority = 'STANDARD' } = req.body;
    if (!doctorId || !patientName?.trim()) {
      return res.status(400).json({ success: false, message: 'Doctor and patient name are required.' });
    }

    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor || !doctor.isActive) {
      return res.status(400).json({ success: false, message: 'Doctor not found or inactive.' });
    }

    const now = new Date();
    const serviceDay = new Date();
    serviceDay.setHours(0, 0, 0, 0);

    let patient;
    if (patientPhone?.trim()) {
      patient = await prisma.patient.findFirst({ where: { phone: patientPhone.trim() } });
    }
    if (!patient) {
      patient = await prisma.patient.create({
        data: {
          id: randomUUID(),
          fullName: patientName.trim(),
          phone: patientPhone?.trim() || null,
          updatedAt: now,
        },
      });
    }

    const counter = await prisma.queueCounter.upsert({
      where: { doctorId_serviceDay: { doctorId: doctor.id, serviceDay } },
      update: { lastNumber: { increment: 1 }, updatedAt: now },
      create: { doctorId: doctor.id, serviceDay, lastNumber: 1, updatedAt: now },
    });

    const ticket = await prisma.queueTicket.create({
      data: {
        id: randomUUID(),
        doctorId: doctor.id,
        patientId: patient.id,
        serviceDay,
        ticketNumber: counter.lastNumber,
        source: 'WALK_IN',
        status: 'WAITING',
        priority: priority === 'STAFF_PRIORITY' ? 'STAFF_PRIORITY' : 'STANDARD',
        checkedInAt: now,
        queueEnteredAt: now,
        updatedAt: now,
      },
      include: {
        Patient: { select: { fullName: true, phone: true } },
      },
    });

    const io = req.app.get('io');
    if (io) {
      const walkInPayload = {
        event: 'queue:updated',
        action: 'walkin_created',
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        doctorId: doctor.id,
        status: 'WAITING',
        patientName: patient.fullName,
        source: 'WALK_IN',
      };
      io.to('room:admin').emit('queue:updated', walkInPayload);
      io.to(`room:doctor:${doctor.id}`).emit('queue:updated', walkInPayload);
      // Legacy broadcast
      io.emit('queue_updated', {
        action: 'walkin_created',
        ticketId: ticket.id,
        doctorId: doctor.id,
        status: 'WAITING',
      });
    }

    await logActivity(req.user.id, 'CREATE_WALKIN_TICKET', 'QueueTicket', ticket.id, {
      ticketNumber: ticket.ticketNumber,
      patient: patient.fullName,
    });

    res.status(201).json({ success: true, data: ticket });
  } catch (err) {
    console.error('createWalkInTicket error:', err);
    res.status(500).json({ success: false, message: 'Failed to create walk-in ticket.' });
  }
}

// ── Alerts for the dashboard bell ────────────────────────────────────────────
// Derived from live data (no table of its own): patients waiting too long today, and poor feedback from the last 24 h.
export const LONG_WAIT_MINUTES = 30;

export async function getNotifications(req, res) {
  try {
    // Admins see the whole clinic; a doctor only sees their own patients, bookings and feedback.
    const isDoctor = req.user?.role === 'DOCTOR';
    let mine = {};
    if (isDoctor) {
      const me = await prisma.doctor.findUnique({ where: { userId: req.user.id }, select: { id: true } });
      if (!me) return res.json({ success: true, data: { count: 0, items: [] } });
      mine = { doctorId: me.id };
    }
    const link = (adminPath, doctorPath) => (isDoctor ? doctorPath : adminPath);
    const now = Date.now();
    const waitingSince = new Date(now - LONG_WAIT_MINUTES * 60 * 1000);
    const dayAgo = new Date(now - 24 * 60 * 60 * 1000);

    const [newTickets, newBookings, longWaits, poorFeedback] = await Promise.all([
      prisma.queueTicket.findMany({
        where: { ...mine, createdAt: { gte: dayAgo } },
        orderBy: { createdAt: 'desc' }, take: 10,
        select: { id: true, ticketNumber: true, createdAt: true, Patient: { select: { fullName: true } }, Doctor: { select: { User: { select: { fullName: true } } } } },
      }),
      prisma.reservation.findMany({
        where: { ...mine, createdAt: { gte: dayAgo } },
        orderBy: { createdAt: 'desc' }, take: 10,
        select: { id: true, reference: true, createdAt: true, scheduledAt: true, Patient: { select: { fullName: true } }, Doctor: { select: { User: { select: { fullName: true } } } } },
      }),
      prisma.queueTicket.findMany({
        where: { ...mine, status: 'WAITING', checkedInAt: { lte: waitingSince, gte: dayAgo } },
        orderBy: { checkedInAt: 'asc' },
        take: 10,
        select: {
          id: true, ticketNumber: true, checkedInAt: true,
          Patient: { select: { fullName: true } },
          Doctor: { select: { User: { select: { fullName: true } } } },
        },
      }),
      prisma.feedback.findMany({
        where: { ...mine, createdAt: { gte: dayAgo }, OR: [{ consultationRating: { lte: 2 } }, { waitingRating: { lte: 2 } }] },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, doctorId: true, consultationRating: true, waitingRating: true, createdAt: true },
      }),
    ]);

    const doctors = poorFeedback.length
      ? await prisma.doctor.findMany({ where: { id: { in: poorFeedback.map((f) => f.doctorId) } }, select: { id: true, User: { select: { fullName: true } } } })
      : [];
    const doctorName = Object.fromEntries(doctors.map((d) => [d.id, d.User?.fullName]));

    const items = [
      ...newTickets.map((t) => ({
        id: `ticket-${t.id}`, type: 'new_ticket', at: t.createdAt, link: link('/admin/operations', '/doctor/consultations'),
        patient: t.Patient?.fullName, doctor: t.Doctor?.User?.fullName, ticketNumber: t.ticketNumber,
      })),
      ...newBookings.map((r) => ({
        id: `res-${r.id}`, type: 'new_reservation', at: r.createdAt, link: link('/admin/calendar', '/doctor/calendar'),
        patient: r.Patient?.fullName, doctor: r.Doctor?.User?.fullName, reference: r.reference, scheduledAt: r.scheduledAt,
      })),
      ...longWaits.map((t) => ({
        id: `wait-${t.id}`, type: 'long_wait', at: t.checkedInAt, link: link('/admin/operations', '/doctor/consultations'),
        patient: t.Patient?.fullName, doctor: t.Doctor?.User?.fullName, ticketNumber: t.ticketNumber,
        minutes: Math.round((now - new Date(t.checkedInAt).getTime()) / 60000),
      })),
      ...poorFeedback.map((f) => ({
        id: `fb-${f.id}`, type: 'poor_feedback', at: f.createdAt, link: link('/admin/feedback', '/doctor/consultations'),
        doctor: doctorName[f.doctorId], consultationRating: f.consultationRating, waitingRating: f.waitingRating,
      })),
    ];
    items.sort((a, b) => new Date(b.at) - new Date(a.at));
    res.json({ success: true, data: { count: items.length, items } });
  } catch (err) {
    console.error('getNotifications error:', err);
    res.status(500).json({ success: false, message: 'Failed to load notifications.' });
  }
}
