/**
 * Clinical Controller — priority changes, consultation notes and feedback reads.
 * Mounted at /api/clinical (JWT required); role rules are enforced per route in clinicalRoutes.js
 * and again here (a doctor only touches their own tickets / notes).
 *
 * Consultation notes: ADMIN has no route at all. Only the author, or a doctor the author explicitly
 * granted access to (NoteAccessGrant), can read them. Every access is written to NoteAuditLog.
 */

import { randomUUID } from 'crypto';
import prisma from '../db.js';
import { logActivity } from './adminController.js';

const myDoctor = (req) => prisma.doctor.findUnique({ where: { userId: req.user.id }, select: { id: true } });
const fail = (res, code, message) => res.status(code).json({ success: false, message });
const serverError = (res, name, err, message) => { console.error(`${name} error:`, err); fail(res, 500, message); };
const todayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const isUrgent = (p) => p === 'URGENT' || p === 'STAFF_PRIORITY';

/** Ticket the caller may manage: admins any, doctors only their own. Sends the error and returns null otherwise. */
async function manageableTicket(req, res) {
  const t = await prisma.queueTicket.findUnique({ where: { id: req.params.id } });
  if (!t) { fail(res, 404, 'Queue ticket not found.'); return null; }
  if (req.user.role === 'DOCTOR') {
    const d = await myDoctor(req);
    if (!d || d.id !== t.doctorId) { fail(res, 403, 'Permission denied. Unauthorized role.'); return null; }
  }
  return t;
}

/** Route guard: a doctor may only act on their own tickets (ADMIN keeps using /api/admin). */
export async function ownTicketOnly(req, res, next) {
  try { if (await manageableTicket(req, res)) next(); }
  catch (err) { serverError(res, 'ownTicketOnly', err, 'Failed to update ticket.'); }
}

// ── PATCH /tickets/:id/priority  { priority: STANDARD | URGENT, reason } (ADMIN, DOCTOR) ──
export async function setTicketPriority(req, res) {
  try {
    const { priority } = req.body;
    const reason = String(req.body.reason || '').trim().slice(0, 300);
    if (!['STANDARD', 'URGENT'].includes(priority)) return fail(res, 400, 'Invalid priority.');
    if (priority === 'URGENT' && !reason) return fail(res, 400, 'A reason is required to mark a ticket urgent.');
    const t = await manageableTicket(req, res);
    if (!t) return;
    if (['COMPLETED', 'CANCELLED'].includes(t.status)) return fail(res, 409, 'This ticket is already closed.');
    if (isUrgent(t.priority) === (priority === 'URGENT')) return res.json({ success: true, data: { priority: t.priority } }); // already so

    const now = new Date();
    await prisma.$transaction([
      prisma.queueTicket.update({
        where: { id: t.id },
        data: { priority, priorityReason: priority === 'URGENT' ? reason : null, priorityAssignedById: req.user.id, updatedAt: now },
      }),
      prisma.queueEvent.create({
        data: {
          id: randomUUID(),
          type: priority === 'URGENT' ? 'PRIORITY_ASSIGNED' : 'PRIORITY_REMOVED',
          doctorId: t.doctorId, ticketId: t.id, actorUserId: req.user.id,
          details: { from: isUrgent(t.priority) ? 'URGENT' : 'STANDARD', to: priority, reason: reason || null },
        },
      }),
    ]);
    req.app.get('io')?.emit('queue_updated', { action: 'priority_changed', ticketId: t.id, doctorId: t.doctorId });
    await logActivity(req.user.id, priority === 'URGENT' ? 'PRIORITY_ASSIGNED' : 'PRIORITY_REMOVED', 'QueueTicket', t.id, { ticketNumber: t.ticketNumber, reason: reason || null });
    res.json({ success: true, data: { priority } });
  } catch (err) { serverError(res, 'setTicketPriority', err, 'Failed to update priority.'); }
}

// ── GET /tickets/:id/priority-history (ADMIN, DOCTOR) ──
export async function getPriorityHistory(req, res) {
  try {
    const t = await manageableTicket(req, res);
    if (!t) return;
    const events = await prisma.queueEvent.findMany({
      where: { ticketId: t.id, type: { in: ['PRIORITY_ASSIGNED', 'PRIORITY_REMOVED'] } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, type: true, details: true, createdAt: true, User: { select: { fullName: true, role: true } } },
    });
    res.json({ success: true, data: events });
  } catch (err) { serverError(res, 'getPriorityHistory', err, 'Failed to load priority history.'); }
}

// ── GET /doctor/queue — today's tickets for the signed-in doctor (DOCTOR) ──
export async function getMyQueue(req, res) {
  try {
    const d = await myDoctor(req);
    if (!d) return fail(res, 403, 'Permission denied. Unauthorized role.');
    const tickets = await prisma.queueTicket.findMany({
      where: { doctorId: d.id, serviceDay: todayStart(), OR: [{ reservationId: null }, { Reservation: { status: 'CHECKED_IN' } }] },
      orderBy: [{ priority: 'desc' }, { ticketNumber: 'asc' }],
      select: {
        id: true, ticketNumber: true, status: true, priority: true, priorityReason: true, patientId: true,
        Patient: { select: { fullName: true } },
        Consultation: { select: { id: true } },
      },
    });
    res.json({ success: true, data: tickets.map((t) => ({ ...t, priority: isUrgent(t.priority) ? 'URGENT' : 'STANDARD' })) });
  } catch (err) { serverError(res, 'getMyQueue', err, 'Failed to load queue.'); }
}

// ── Consultation notes (DOCTOR only) ─────────────────────────────────────────
const audit = (noteId, patientId, actorUserId, action) =>
  prisma.noteAuditLog.create({ data: { id: randomUUID(), noteId, patientId, actorUserId, action } }).catch((e) => console.error('note audit failed:', e.message));
const cleanBody = (b) => String(b || '').trim().slice(0, 5000);

/** Authors whose notes about this patient the caller may read: themselves + doctors who granted them access. */
async function readableAuthors(userId, patientId) {
  const grants = await prisma.noteAccessGrant.findMany({ where: { granteeUserId: userId, patientId, revokedAt: null }, select: { grantedByUserId: true } });
  return [userId, ...grants.map((g) => g.grantedByUserId)];
}

export async function listPatientNotes(req, res) {
  try {
    const { patientId } = req.params;
    const authors = await readableAuthors(req.user.id, patientId);
    const notes = await prisma.consultationNote.findMany({
      where: { patientId, deletedAt: null, authorUserId: { in: authors } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, consultationId: true, authorUserId: true, body: true, createdAt: true, updatedAt: true },
    });
    const users = await prisma.user.findMany({ where: { id: { in: [...new Set(notes.map((n) => n.authorUserId))] } }, select: { id: true, fullName: true } });
    const names = Object.fromEntries(users.map((u) => [u.id, u.fullName]));
    await audit(null, patientId, req.user.id, 'VIEW');
    res.json({ success: true, data: notes.map((n) => ({ ...n, authorName: names[n.authorUserId], mine: n.authorUserId === req.user.id })) });
  } catch (err) { serverError(res, 'listPatientNotes', err, 'Failed to load notes.'); }
}

export async function createNote(req, res) {
  try {
    const body = cleanBody(req.body.body);
    if (!body) return fail(res, 400, 'Note text is required.');
    const d = await myDoctor(req);
    const c = await prisma.consultation.findUnique({ where: { id: req.params.consultationId }, select: { id: true, doctorId: true, QueueTicket: { select: { patientId: true } } } });
    if (!c || !d || c.doctorId !== d.id) {
      if (c) await audit(null, c.QueueTicket.patientId, req.user.id, 'DENIED');
      return fail(res, 403, 'Only the treating doctor can add notes to this consultation.');
    }
    const note = await prisma.consultationNote.create({
      data: { id: randomUUID(), consultationId: c.id, authorUserId: req.user.id, patientId: c.QueueTicket.patientId, body, updatedAt: new Date() },
    });
    await audit(note.id, note.patientId, req.user.id, 'CREATE');
    res.status(201).json({ success: true, data: { id: note.id } });
  } catch (err) { serverError(res, 'createNote', err, 'Failed to save note.'); }
}

async function ownNote(req, res) {
  const n = await prisma.consultationNote.findUnique({ where: { id: req.params.id } });
  if (!n || n.deletedAt) { fail(res, 404, 'Note not found.'); return null; }
  if (n.authorUserId !== req.user.id) { await audit(n.id, n.patientId, req.user.id, 'DENIED'); fail(res, 403, 'Only the author can change this note.'); return null; }
  return n;
}

export async function updateNote(req, res) {
  try {
    const body = cleanBody(req.body.body);
    if (!body) return fail(res, 400, 'Note text is required.');
    const n = await ownNote(req, res);
    if (!n) return;
    await prisma.consultationNote.update({ where: { id: n.id }, data: { body, updatedAt: new Date() } });
    await audit(n.id, n.patientId, req.user.id, 'EDIT');
    res.json({ success: true });
  } catch (err) { serverError(res, 'updateNote', err, 'Failed to save note.'); }
}

export async function deleteNote(req, res) {
  try {
    const n = await ownNote(req, res);
    if (!n) return;
    await prisma.consultationNote.update({ where: { id: n.id }, data: { deletedAt: new Date(), updatedAt: new Date() } }); // soft delete keeps the audit trail meaningful
    await audit(n.id, n.patientId, req.user.id, 'DELETE');
    res.json({ success: true });
  } catch (err) { serverError(res, 'deleteNote', err, 'Failed to delete note.'); }
}

// Sharing: the author grants another doctor read access to their notes about one patient.
export async function listGrants(req, res) {
  try {
    const grants = await prisma.noteAccessGrant.findMany({ where: { grantedByUserId: req.user.id, patientId: req.params.patientId, revokedAt: null } });
    const users = await prisma.user.findMany({ where: { id: { in: grants.map((g) => g.granteeUserId) } }, select: { id: true, fullName: true } });
    const names = Object.fromEntries(users.map((u) => [u.id, u.fullName]));
    res.json({ success: true, data: grants.map((g) => ({ id: g.id, doctorUserId: g.granteeUserId, doctorName: names[g.granteeUserId], createdAt: g.createdAt })) });
  } catch (err) { serverError(res, 'listGrants', err, 'Failed to load access list.'); }
}

export async function createGrant(req, res) {
  try {
    const { patientId } = req.params;
    const { doctorUserId } = req.body;
    if (!doctorUserId || doctorUserId === req.user.id) return fail(res, 400, 'Choose another doctor.');
    const wrote = await prisma.consultationNote.findFirst({ where: { patientId, authorUserId: req.user.id, deletedAt: null }, select: { id: true } });
    if (!wrote) return fail(res, 403, 'You can only share notes you wrote for this patient.');
    const target = await prisma.user.findFirst({ where: { id: doctorUserId, role: 'DOCTOR', isActive: true }, select: { id: true } });
    if (!target) return fail(res, 404, 'Doctor not found.');
    const exists = await prisma.noteAccessGrant.findFirst({ where: { patientId, granteeUserId: target.id, grantedByUserId: req.user.id, revokedAt: null } });
    if (!exists) {
      await prisma.noteAccessGrant.create({ data: { id: randomUUID(), patientId, granteeUserId: target.id, grantedByUserId: req.user.id } });
      await audit(null, patientId, req.user.id, 'GRANT');
    }
    res.status(201).json({ success: true });
  } catch (err) { serverError(res, 'createGrant', err, 'Failed to share notes.'); }
}

export async function revokeGrant(req, res) {
  try {
    const g = await prisma.noteAccessGrant.findUnique({ where: { id: req.params.id } });
    if (!g || g.grantedByUserId !== req.user.id || g.revokedAt) return fail(res, 404, 'Access entry not found.');
    await prisma.noteAccessGrant.update({ where: { id: g.id }, data: { revokedAt: new Date() } });
    await audit(null, g.patientId, req.user.id, 'REVOKE');
    res.json({ success: true });
  } catch (err) { serverError(res, 'revokeGrant', err, 'Failed to revoke access.'); }
}

/** Colleagues the author can share with. */
export async function listColleagues(req, res) {
  try {
    const users = await prisma.user.findMany({ where: { role: 'DOCTOR', isActive: true, id: { not: req.user.id } }, select: { id: true, fullName: true }, orderBy: { fullName: 'asc' } });
    res.json({ success: true, data: users });
  } catch (err) { serverError(res, 'listColleagues', err, 'Failed to load doctors.'); }
}

/** Who accessed notes about this patient — visible only to doctors who wrote notes for them. */
export async function patientNoteAudit(req, res) {
  try {
    const { patientId } = req.params;
    const wrote = await prisma.consultationNote.findFirst({ where: { patientId, authorUserId: req.user.id }, select: { id: true } });
    if (!wrote) return fail(res, 403, 'Permission denied. Unauthorized role.');
    const rows = await prisma.noteAuditLog.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' }, take: 50 });
    const users = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorUserId))] } }, select: { id: true, fullName: true } });
    const names = Object.fromEntries(users.map((u) => [u.id, u.fullName]));
    res.json({ success: true, data: rows.map((r) => ({ id: r.id, action: r.action, actorName: names[r.actorUserId], createdAt: r.createdAt })) });
  } catch (err) { serverError(res, 'patientNoteAudit', err, 'Failed to load audit history.'); }
}

// ── GET /feedback (ADMIN: all, DOCTOR: own) ──
export async function listFeedback(req, res) {
  try {
    let where = {};
    if (req.user.role === 'DOCTOR') {
      const d = await myDoctor(req);
      if (!d) return fail(res, 403, 'Permission denied. Unauthorized role.');
      where = { doctorId: d.id };
    }
    const rows = await prisma.feedback.findMany({
      where, orderBy: { createdAt: 'desc' }, take: 200,
      select: { id: true, doctorId: true, consultationRating: true, waitingRating: true, comment: true, createdAt: true },
    });
    const doctors = await prisma.doctor.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.doctorId))] } }, select: { id: true, User: { select: { fullName: true } } } });
    const names = Object.fromEntries(doctors.map((d) => [d.id, d.User?.fullName]));
    const avg = (k) => (rows.length ? Math.round((rows.reduce((s, r) => s + r[k], 0) / rows.length) * 10) / 10 : null);
    res.json({
      success: true,
      data: { count: rows.length, avgConsultation: avg('consultationRating'), avgWaiting: avg('waitingRating'), items: rows.map((r) => ({ ...r, doctorName: names[r.doctorId] })) },
    });
  } catch (err) { serverError(res, 'listFeedback', err, 'Failed to load feedback.'); }
}

/**
 * Shared by the mobile and website endpoints: create feedback for a COMPLETED ticket, once per consultation.
 * Returns { code, message } on rejection, or {} on success.
 */
export async function saveFeedback(ticketId, patientId, body) {
  const consultationRating = Number(body.consultationRating), waitingRating = Number(body.waitingRating);
  const ok = (n) => Number.isInteger(n) && n >= 1 && n <= 5;
  if (!ok(consultationRating) || !ok(waitingRating)) return { code: 400, message: 'Ratings must be between 1 and 5.' };
  const t = await prisma.queueTicket.findUnique({ where: { id: ticketId }, include: { Consultation: true } });
  if (!t || t.patientId !== patientId) return { code: 404, message: 'Ticket not found.' };
  if (t.status !== 'COMPLETED' || !t.Consultation) return { code: 409, message: 'Feedback is available after your consultation is completed.' };
  try {
    await prisma.feedback.create({
      data: {
        id: randomUUID(), consultationId: t.Consultation.id, patientId, doctorId: t.doctorId,
        consultationRating, waitingRating, comment: String(body.comment || '').trim().slice(0, 500) || null,
      },
    });
  } catch (err) {
    if (err.code === 'P2002') return { code: 409, message: 'Feedback was already submitted for this consultation.' }; // unique consultationId
    throw err;
  }
  return {};
}

// ── Medications and prescriptions (DOCTOR only) ──────────────────────────────
// Raw SQL on purpose: the two tables are new and the running Prisma client was generated before them.
// shortcut: switch to prisma.medication / prisma.prescriptionItem once `npx prisma generate` has been run with the server stopped.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (v, n = 200) => String(v ?? '').trim().slice(0, n) || null;
const MAX_RX_ITEMS = 20;

export async function listMedications(req, res) {
  try {
    const rows = await prisma.$queryRaw`SELECT id, name, form, strength FROM "Medication" WHERE "isActive" = true ORDER BY lower(name), strength`;
    res.json({ success: true, data: rows });
  } catch (err) { serverError(res, 'listMedications', err, 'Failed to load medications.'); }
}

export async function createMedication(req, res) {
  try {
    const name = clean(req.body.name, 120);
    if (!name) return fail(res, 400, 'Medication name is required.');
    const form = clean(req.body.form, 40), strength = clean(req.body.strength, 40);
    const dup = await prisma.$queryRaw`SELECT id FROM "Medication" WHERE "isActive" = true AND lower(name) = lower(${name})
      AND coalesce(lower(form), '') = coalesce(lower(${form}), '') AND coalesce(lower(strength), '') = coalesce(lower(${strength}), '') LIMIT 1`;
    if (dup.length) return fail(res, 409, 'This medication is already in the list.');
    const id = randomUUID();
    await prisma.$executeRaw`INSERT INTO "Medication" (id, name, form, strength, "createdByUserId") VALUES (${id}::uuid, ${name}, ${form}, ${strength}, ${req.user.id}::uuid)`;
    res.status(201).json({ success: true, data: { id, name, form, strength } });
  } catch (err) { serverError(res, 'createMedication', err, 'Failed to add medication.'); }
}

/** "Remove" hides the medication from the list; prescriptions already written keep its name. */
export async function removeMedication(req, res) {
  try {
    if (!UUID.test(req.params.id)) return fail(res, 404, 'Medication not found.');
    const n = await prisma.$executeRaw`UPDATE "Medication" SET "isActive" = false WHERE id = ${req.params.id}::uuid AND "isActive" = true`;
    if (!n) return fail(res, 404, 'Medication not found.');
    res.json({ success: true });
  } catch (err) { serverError(res, 'removeMedication', err, 'Failed to remove medication.'); }
}

export async function listPatientPrescriptions(req, res) {
  try {
    const { patientId } = req.params;
    if (!UUID.test(patientId)) return fail(res, 404, 'Patient not found.');
    const authors = await readableAuthors(req.user.id, patientId); // same rule as notes: mine + doctors who shared theirs
    const rows = await prisma.$queryRaw`
      SELECT pi.id, pi."consultationId", pi."authorUserId", pi."medicationName", pi.dosage, pi.frequency, pi.duration, pi.instructions, pi."createdAt", u."fullName" AS "authorName", d.specialty, dep.name AS department
      FROM "PrescriptionItem" pi LEFT JOIN "User" u ON u.id = pi."authorUserId"
      LEFT JOIN "Consultation" c ON c.id = pi."consultationId" LEFT JOIN "Doctor" d ON d.id = c."doctorId" LEFT JOIN "Department" dep ON dep.id = d."departmentId"
      WHERE pi."patientId" = ${patientId}::uuid AND pi."deletedAt" IS NULL AND pi."authorUserId" = ANY(${authors}::uuid[])
      ORDER BY pi."createdAt" DESC, pi."medicationName"`;
    await audit(null, patientId, req.user.id, 'RX_VIEW');
    res.json({ success: true, data: rows.map((r) => ({ ...r, mine: r.authorUserId === req.user.id })) });
  } catch (err) { serverError(res, 'listPatientPrescriptions', err, 'Failed to load prescriptions.'); }
}

/** Saves a whole prescription (1-20 medications) for a consultation; only the treating doctor may. */
export async function createPrescription(req, res) {
  try {
    const raw = Array.isArray(req.body.items) ? req.body.items : [];
    if (raw.length === 0 || raw.length > MAX_RX_ITEMS) return fail(res, 400, `Add between 1 and ${MAX_RX_ITEMS} medications.`);
    const d = await myDoctor(req);
    const c = UUID.test(req.params.consultationId) ? await prisma.consultation.findUnique({ where: { id: req.params.consultationId }, select: { id: true, doctorId: true, QueueTicket: { select: { patientId: true } } } }) : null;
    if (!c || !d || c.doctorId !== d.id) {
      if (c) await audit(null, c.QueueTicket.patientId, req.user.id, 'DENIED');
      return fail(res, 403, 'Only the treating doctor can prescribe in this consultation.');
    }
    const items = [];
    for (const it of raw) {
      let name = clean(it.medicationName, 160), medId = null;
      if (it.medicationId) {
        if (!UUID.test(it.medicationId)) return fail(res, 400, 'Unknown medication.');
        const [m] = await prisma.$queryRaw`SELECT id, name, form, strength FROM "Medication" WHERE id = ${it.medicationId}::uuid AND "isActive" = true`;
        if (!m) return fail(res, 400, 'A selected medication is no longer in the list.');
        medId = m.id; name = [m.name, m.strength, m.form].filter(Boolean).join(' · ');
      }
      if (!name) return fail(res, 400, 'Each line needs a medication.');
      items.push({ medId, name, dosage: clean(it.dosage), frequency: clean(it.frequency), duration: clean(it.duration), instructions: clean(it.instructions, 500) });
    }
    const warnings = await safetyWarnings(c.QueueTicket.patientId, items, req.user.id);
    if (warnings.length && req.body.acknowledged !== true) {
      return res.status(409).json({ success: false, needsConfirmation: true, warnings, message: 'Check the warnings before prescribing.' });
    }
    await prisma.$transaction(items.map((i) => prisma.$executeRaw`
      INSERT INTO "PrescriptionItem" (id, "consultationId", "patientId", "authorUserId", "medicationId", "medicationName", dosage, frequency, duration, instructions)
      VALUES (${randomUUID()}::uuid, ${c.id}::uuid, ${c.QueueTicket.patientId}::uuid, ${req.user.id}::uuid, ${i.medId}::uuid, ${i.name}, ${i.dosage}, ${i.frequency}, ${i.duration}, ${i.instructions})`));
    await audit(null, c.QueueTicket.patientId, req.user.id, warnings.length ? 'RX_ADD_WARNINGS_ACKNOWLEDGED' : 'RX_ADD');
    res.status(201).json({ success: true, data: { count: items.length } });
  } catch (err) { serverError(res, 'createPrescription', err, 'Failed to save prescription.'); }
}

export async function deletePrescriptionItem(req, res) {
  try {
    if (!UUID.test(req.params.id)) return fail(res, 404, 'Prescription line not found.');
    const [row] = await prisma.$queryRaw`SELECT "patientId", "authorUserId" FROM "PrescriptionItem" WHERE id = ${req.params.id}::uuid AND "deletedAt" IS NULL`;
    if (!row) return fail(res, 404, 'Prescription line not found.');
    if (row.authorUserId !== req.user.id) { await audit(null, row.patientId, req.user.id, 'DENIED'); return fail(res, 403, 'Only the prescribing doctor can remove this line.'); }
    await prisma.$executeRaw`UPDATE "PrescriptionItem" SET "deletedAt" = now() WHERE id = ${req.params.id}::uuid`;
    await audit(null, row.patientId, req.user.id, 'RX_REMOVE');
    res.json({ success: true });
  } catch (err) { serverError(res, 'deletePrescriptionItem', err, 'Failed to remove prescription line.'); }
}

// ── Prescription safety check, allergies, patient view ───────────────────────
const baseName = (label) => String(label).split(' · ')[0].trim().toLowerCase();
const allergyTerms = (text) => String(text || '').split(/[,;\n،]+/).map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 3);

/**
 * Compares medication NAMES only: possible allergy match, same medication twice in one prescription, and the same
 * medication already prescribed in the last 30 days (only by authors this doctor may read). It knows nothing about
 * drug classes or interactions, so "no warning" never means "safe".
 */
async function safetyWarnings(patientId, items, userId) {
  const warnings = [];
  const [p] = await prisma.$queryRaw`SELECT allergies FROM "Patient" WHERE id = ${patientId}::uuid`;
  const terms = allergyTerms(p?.allergies);
  const authors = await readableAuthors(userId, patientId);
  const recent = await prisma.$queryRaw`SELECT "medicationId", "medicationName", "createdAt" FROM "PrescriptionItem"
    WHERE "patientId" = ${patientId}::uuid AND "deletedAt" IS NULL AND "createdAt" > now() - interval '30 days' AND "authorUserId" = ANY(${authors}::uuid[]) ORDER BY "createdAt" DESC`;
  const seen = new Set();
  for (const it of items) {
    const base = baseName(it.name);
    const hit = terms.find((t) => base.includes(t) || (base.length >= 3 && t.includes(base)));
    if (hit) warnings.push({ type: 'allergy', medication: it.name, allergy: hit });
    const key = it.medId || base;
    if (seen.has(key)) warnings.push({ type: 'duplicate', medication: it.name }); else seen.add(key);
    const prev = recent.find((r) => (it.medId && r.medicationId === it.medId) || baseName(r.medicationName) === base);
    if (prev) warnings.push({ type: 'recent', medication: it.name, date: prev.createdAt });
  }
  return warnings;
}

/** A doctor may read or edit a patient's allergy list only if they have held a consultation with that patient. */
async function treats(req, patientId) {
  const d = await myDoctor(req);
  if (!d || !UUID.test(patientId)) return false;
  const [row] = await prisma.$queryRaw`SELECT 1 AS ok FROM "Consultation" c JOIN "QueueTicket" qt ON qt.id = c."ticketId" WHERE c."doctorId" = ${d.id}::uuid AND qt."patientId" = ${patientId}::uuid LIMIT 1`;
  return !!row;
}

export async function getAllergies(req, res) {
  try {
    if (!(await treats(req, req.params.patientId))) return fail(res, 403, 'You have no consultation with this patient.');
    const [p] = await prisma.$queryRaw`SELECT allergies FROM "Patient" WHERE id = ${req.params.patientId}::uuid`;
    res.json({ success: true, data: { allergies: p?.allergies || '' } });
  } catch (err) { serverError(res, 'getAllergies', err, 'Failed to load allergies.'); }
}

export async function setAllergies(req, res) {
  try {
    if (!(await treats(req, req.params.patientId))) { await audit(null, req.params.patientId, req.user.id, 'DENIED').catch(() => {}); return fail(res, 403, 'You have no consultation with this patient.'); }
    const allergies = clean(req.body.allergies, 500);
    await prisma.$executeRaw`UPDATE "Patient" SET allergies = ${allergies}, "updatedAt" = now() WHERE id = ${req.params.patientId}::uuid`;
    await audit(null, req.params.patientId, req.user.id, 'ALLERGY_EDIT');
    res.json({ success: true, data: { allergies: allergies || '' } });
  } catch (err) { serverError(res, 'setAllergies', err, 'Failed to save allergies.'); }
}

/** All prescriptions of one patient, grouped per consultation (newest first), with doctor details for the printable sheet. */
export async function prescriptionGroupsFor(patientId) {
  const rows = await prisma.$queryRaw`
    SELECT pi.id, pi."consultationId", pi."medicationName", pi.dosage, pi.frequency, pi.duration, pi.instructions, pi."createdAt",
           u."fullName" AS "doctorName", d.specialty, dep.name AS department
    FROM "PrescriptionItem" pi
    JOIN "Consultation" c ON c.id = pi."consultationId" JOIN "Doctor" d ON d.id = c."doctorId" JOIN "User" u ON u.id = d."userId"
    LEFT JOIN "Department" dep ON dep.id = d."departmentId"
    WHERE pi."patientId" = ${patientId}::uuid AND pi."deletedAt" IS NULL
    ORDER BY pi."createdAt" DESC, pi."medicationName"`;
  const groups = [];
  for (const r of rows) {
    let g = groups.find((x) => x.consultationId === r.consultationId);
    if (!g) { g = { consultationId: r.consultationId, date: r.createdAt, doctorName: r.doctorName, specialty: r.specialty, department: r.department, items: [] }; groups.push(g); }
    g.items.push({ id: r.id, medicationName: r.medicationName, dosage: r.dosage, frequency: r.frequency, duration: r.duration, instructions: r.instructions });
  }
  return groups;
}

/** GET /api/clinical/my/prescriptions - the signed-in patient's own prescriptions (web). */
export async function myPrescriptions(req, res) {
  try {
    const [p] = await prisma.$queryRaw`SELECT id, "fullName" FROM "Patient" WHERE "userId" = ${req.user.id}::uuid`;
    if (!p) return res.json({ success: true, data: { patientName: req.user.fullName || '', groups: [] } });
    res.json({ success: true, data: { patientName: p.fullName, groups: await prescriptionGroupsFor(p.id) } });
  } catch (err) { serverError(res, 'myPrescriptions', err, 'Failed to load prescriptions.'); }
}
