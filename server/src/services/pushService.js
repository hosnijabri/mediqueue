/**
 * Push notifications for the patient mobile app.
 *
 * Triggered from the one place queue statuses change (updateQueueTicketStatus):
 *   - doctor/staff calls the patient            → "It's your turn"
 *   - the queue moves and ≤ APPROACH_AHEAD waiting ahead → "Your turn is approaching" (once per ticket)
 * Only patients with a registered device get anything; each notification is also saved in the
 * existing Notification table (history + the "once" check).
 *
 * FCM is optional: set FIREBASE_SERVICE_ACCOUNT_PATH in server/.env to a Firebase service-account
 * JSON. Without it nothing is pushed (real-time in-app updates still work).
 */

import fs from 'node:fs';
import { randomUUID } from 'crypto';
import prisma from '../db.js';
import { MINUTES_PER_PATIENT } from '../controllers/agendaController.js';
import { waitingQueue } from '../controllers/mobileController.js';
import { normLang, tp, DATE_LOCALE } from '../i18n.js';

const APPROACH_AHEAD = 2; // notify when this many patients (or fewer) are ahead

let fcm;
let tried = false;
async function messaging() {
  if (tried) return fcm;
  tried = true;
  const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!path) {
    console.warn('[Push] FIREBASE_SERVICE_ACCOUNT_PATH not set — push notifications disabled.');
    return null;
  }
  try {
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getMessaging } = await import('firebase-admin/messaging');
    initializeApp({ credential: cert(JSON.parse(fs.readFileSync(path, 'utf8'))) });
    fcm = getMessaging();
  } catch (err) {
    console.error('[Push] Firebase init failed:', err.message);
  }
  return fcm;
}

/**
 * `build(lang)` returns { title, body } in a language. Each device gets its own language; the saved
 * Notification row (and the duplicate check) uses the patient's language.
 */
async function notify(patientId, type, build, data) {
  const tokens = await prisma.deviceToken.findMany({ where: { patientId }, select: { token: true, lang: true } });
  if (tokens.length === 0) return; // patient doesn't use the app
  const patient = await prisma.patient.findUnique({ where: { id: patientId }, select: { lang: true } });
  const saved = build(normLang(patient?.lang));
  // Same status submitted twice (double click, retry): the same message within a minute is sent once.
  const dup = await prisma.notification.findFirst({
    where: { patientId, type, message: saved.body, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: { id: true },
  });
  if (dup) return;
  await prisma.notification.create({ data: { id: randomUUID(), patientId, type, message: saved.body } });

  const m = await messaging();
  if (!m) return;
  const dead = [];
  for (const lang of new Set(tokens.map((t) => normLang(t.lang)))) {
    const group = tokens.filter((t) => normLang(t.lang) === lang);
    const { title, body } = build(lang);
    const res = await m.sendEachForMulticast({ tokens: group.map((t) => t.token), notification: { title, body }, data: { type, ...data }, android: { priority: 'high' } });
    res.responses.forEach((r, i) => {
      if (!r.success && /not-registered|invalid-registration-token|invalid-argument/.test(r.error?.code || '')) dead.push(group[i].token);
    });
  }
  if (dead.length) await prisma.deviceToken.deleteMany({ where: { token: { in: dead } } });
}

/** Call after an appointment (reservation) was cancelled from the agenda. Tells the patient once. */
export async function onReservationCancelled(reservationId) {
  const r = await prisma.reservation.findUnique({
    where: { id: reservationId },
    select: { patientId: true, reference: true, scheduledAt: true, Doctor: { select: { User: { select: { fullName: true } } } } },
  });
  if (!r) return;
  await notify(r.patientId, 'APPOINTMENT_CANCELLED', (lang) => ({
    title: tp(lang, 'apptT'),
    body: tp(lang, 'apptB', { dr: r.Doctor?.User?.fullName || tp(lang, 'theDoctor'), date: r.scheduledAt.toLocaleDateString(DATE_LOCALE[lang]), ref: r.reference }),
  }), { reference: r.reference });
}

/** Call after a ticket changed status. `t` = updated ticket, `prevStatus` = status before the change. */
export async function onTicketStatusChanged(t, prevStatus, doctorName) {
  if (t.status === prevStatus) return; // nothing changed (status submitted again)
  const data = { ticketId: t.id };
  const vars = (lang) => ({ tn: `${tp(lang, 'ticket')} #${t.ticketNumber}`, dr: doctorName || tp(lang, 'theDoctor') });
  const KEYS = { CALLED: ['PATIENT_CALLED', 'called'], IN_CONSULTATION: ['CONSULTATION_STARTED', 'consult'], CANCELLED: ['TICKET_CANCELLED', 'cancel'] }[t.status];
  if (KEYS) {
    await notify(t.patientId, KEYS[0], (lang) => ({ title: tp(lang, `${KEYS[1]}T`), body: tp(lang, `${KEYS[1]}B`, vars(lang)) }), data);
  }

  // The queue just moved: warn patients who are now close to the front.
  const queue = await waitingQueue(t.doctorId, t.serviceDay); // same "who is ahead" rule as the app screen
  for (const [ahead, w] of queue.entries()) {
    if (ahead > APPROACH_AHEAD) break;
    const sent = await prisma.notification.findFirst({
      where: { patientId: w.patientId, type: 'TURN_APPROACHING', createdAt: { gte: w.createdAt } },
      select: { id: true },
    });
    if (sent) continue;
    await notify(w.patientId, 'TURN_APPROACHING', (lang) => ({
      title: tp(lang, 'nearT'),
      body: tp(lang, ahead === 0 ? 'nearNext' : 'nearAhead', { tn: `${tp(lang, 'ticket')} #${w.ticketNumber}`, n: ahead, min: ahead * MINUTES_PER_PATIENT }),
    }), { ticketId: w.id });
  }
}
