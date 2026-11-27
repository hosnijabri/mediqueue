/**
 * Patient mobile app (Capacitor) — the only screen in the native build.
 * Link a booking (reference code + booking phone) → live queue number, patients ahead, estimated
 * wait, position and booking status. Bookings and staff tools stay on the website.
 *
 * Real-time: reuses the existing Socket.IO events (queue_updated / queue:updated) and refetches
 * /api/mobile/status. Push (FCM via Capacitor) covers the app being in the background.
 * Also reachable on the web at /m for testing.
 *
 * Visual design: website teal palette, one screen (no tab bar: there is no second destination).
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';
import i18n from '../../i18n';
import { PushNotifications } from '@capacitor/push-notifications';
import {
  Stethoscope, User, Users, Clock, Activity, Check, Bell, Hash, Phone, Loader2, RefreshCw, CalendarDays, Building2, Ticket,
} from 'lucide-react';
import mobileApi, { MOBILE_TOKEN_KEY } from '../../config/mobileApi';
import FeedbackForm from '../../components/common/FeedbackForm';
import { useSocket } from '../../context/SocketContext';

import PatientPrescriptions from '../../components/common/PatientPrescriptions';
import { T } from '../../i18n/adminDict';
const PUSH_TOKEN_KEY = 'mediqueue_push_token';

// What the patient sees for each state: queue ticket status once checked in, otherwise the booking status.
const PHASE = {
  BOOKED:          { step: 0, tone: 'bg-teal-50 text-teal-700 ring-teal-200' },
  WAITING:         { step: 1, tone: 'bg-teal-100 text-teal-700 ring-teal-200', pulse: true },
  CALLED:          { step: 2, tone: 'bg-amber-100 text-amber-800 ring-amber-200', pulse: true },
  IN_CONSULTATION: { step: 3, tone: 'bg-blue-100 text-blue-700 ring-blue-200' },
  COMPLETED:       { step: 4, tone: 'bg-emerald-100 text-emerald-700 ring-emerald-200' },
  CANCELLED:       { tone: 'bg-rose-100 text-rose-700 ring-rose-200' },
  NO_SHOW:         { tone: 'bg-gray-100 text-gray-600 ring-gray-200' },
};
const STEPS = ['booked', 'arrived', 'called', 'inConsult', 'done'];

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } },
};

const initials = (name = '') =>
  name.replace(/^dr\.?\s+/i, '').split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';

const CARD = 'rounded-3xl bg-white shadow-[0_8px_30px_rgba(13,148,136,0.08)] ring-1 ring-teal-100';
const inputCls = 'w-full rounded-2xl border border-teal-100 bg-teal-50/40 py-3.5 ps-11 pe-4 text-base text-gray-900 placeholder:text-gray-400 focus:border-teal-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-100';

// ── Presentational pieces ─────────────────────────────────────────────────────
function Shell({ children, live }) {
  const { t } = useTranslation();
  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-teal-50 via-white to-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-gray-900">
      <div className="mx-auto w-full max-w-md px-4 pb-8 sm:px-5">
        <header className="flex items-center justify-between py-4">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-teal-600 text-white shadow-sm shadow-teal-300">
              <Stethoscope className="h-4 w-4" aria-hidden />
            </span>
            <span className="text-lg font-bold tracking-tight text-gray-800"><span className="text-teal-600">Medi</span>Queue</span>
          </div>
          {live !== undefined && (
            <span role="status" className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${live ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${live ? 'animate-pulse bg-emerald-500' : 'bg-gray-400'}`} />{live ? t('m.live') : t('m.offline')}
            </span>
          )}
          <LanguageSwitcher />
        </header>
        <main className="space-y-4">{children}</main>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div className="min-w-0 rounded-2xl bg-teal-50/80 px-2 py-3 text-center ring-1 ring-teal-100">
      <Icon className="mx-auto h-4 w-4 text-teal-500" aria-hidden />
      <p className="mt-1.5 break-words text-base font-bold leading-tight text-gray-900">{value}</p>
      <p className="mt-0.5 text-[11px] leading-tight text-gray-500">{label}</p>
    </div>
  );
}

// Visit progress: Booked → Checked in → Called → In consult → Done (from the real booking/ticket status).
function Stepper({ step }) {
  const { t } = useTranslation();
  const finished = step === STEPS.length - 1;
  return (
    <section aria-label={t('m.progress')} className={`${CARD} p-4 pt-5`}>
      <div className="relative">
        <div className="absolute start-[10%] end-[10%] top-[13px] h-0.5 bg-teal-100" />
        <div className="absolute start-[10%] top-[13px] h-0.5 bg-teal-500 transition-all duration-500" style={{ width: `${(step / (STEPS.length - 1)) * 80}%` }} />
        <ol className="relative grid grid-cols-5">
          {STEPS.map((label, i) => {
            const done = i < step || finished;
            const current = i === step && !finished;
            return (
              <li key={label} aria-current={current ? 'step' : undefined} className="flex flex-col items-center gap-1.5">
                <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold transition-colors ${
                  done ? 'bg-teal-600 text-white'
                    : current ? 'bg-white text-teal-700 ring-2 ring-teal-600 shadow-[0_0_0_4px_rgba(13,148,136,0.15)]'
                    : 'bg-teal-50 text-teal-300 ring-1 ring-teal-100'}`}>
                  {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
                </span>
                <span className={`text-center text-[10px] leading-tight ${current ? 'font-semibold text-teal-700' : done ? 'text-gray-600' : 'text-gray-400'}`}>{t(`m.step.${label}`)}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Row({ icon: Icon, label, value, mono }) {
  return (
    <div className="flex items-center gap-3 px-3 py-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-600"><Icon className="h-4 w-4" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wider text-gray-400">{label}</p>
        <p className={`truncate text-sm font-semibold text-gray-900 ${mono ? 'font-mono tracking-wide' : ''}`}>{value}</p>
      </div>
    </div>
  );
}

const loadPrescriptions = () => mobileApi.get('/mobile/prescriptions').then((r) => r.data.data); // module level: a stable reference for PatientPrescriptions

export default function MobileTrackerPage() {
  const { t } = useTranslation();
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;
  const connected = socketCtx?.isConnected;

  const [status, setStatus] = useState(null);
  const [booting, setBooting] = useState(() => !!store.get(MOBILE_TOKEN_KEY));
  const [form, setForm] = useState({ reference: '', phone: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const timer = useRef(null);

  const ticketId = status?.queue?.ticketId;
  const linked = !!status;

  const unlink = useCallback(async () => {
    const pushToken = store.get(PUSH_TOKEN_KEY);
    if (pushToken) await mobileApi.delete('/mobile/push-token', { data: { token: pushToken } }).catch(() => {});
    store.del(MOBILE_TOKEN_KEY); store.del(PUSH_TOKEN_KEY);
    setStatus(null); setBanner('');
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await mobileApi.get('/mobile/status');
      setStatus(res.data.data);
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 404) {
        store.del(MOBILE_TOKEN_KEY); setStatus(null);
      } // other errors (offline): keep showing the last known state
    } finally {
      setBooting(false);
    }
  }, []);

  // Restore a previously linked booking
  useEffect(() => { if (store.get(MOBILE_TOKEN_KEY)) refresh(); }, [refresh]);

  // Real-time: join our ticket room and refetch on any queue change (debounced)
  useEffect(() => {
    if (!linked) return;
    const later = () => { clearTimeout(timer.current); timer.current = setTimeout(refresh, 400); };
    if (socket && connected) {
      if (ticketId) socketCtx.joinTicketRoom(ticketId);
      socket.on('queue:updated', later);
      socket.on('queue_updated', later);
    }
    const poll = setInterval(refresh, 60000); // safety net if the socket drops
    return () => {
      clearTimeout(timer.current); clearInterval(poll);
      socket?.off('queue:updated', later);
      socket?.off('queue_updated', later);
    };
  }, [linked, socket, connected, ticketId, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  // Push notifications (native only)
  useEffect(() => {
    // Opt-in: registering without a Firebase config (google-services.json) can fail natively.
    if (!linked || !Capacitor.isNativePlatform() || import.meta.env.VITE_ENABLE_PUSH !== 'true') return;
    let cancelled = false;
    (async () => {
      try {
        let perm = await PushNotifications.checkPermissions();
        if (perm.receive === 'prompt') perm = await PushNotifications.requestPermissions();
        if (perm.receive !== 'granted' || cancelled) return;
        await PushNotifications.addListener('registration', ({ value }) => {
          store.set(PUSH_TOKEN_KEY, value);
          mobileApi.post('/mobile/push-token', { token: value, platform: Capacitor.getPlatform(), lang: i18n.language }).catch(() => {});
        });
        await PushNotifications.addListener('registrationError', (e) => console.warn('[Push] registration failed', e));
        await PushNotifications.addListener('pushNotificationReceived', (n) => { setBanner(n.body || n.title || ''); refresh(); });
        await PushNotifications.addListener('pushNotificationActionPerformed', () => refresh());
        await PushNotifications.register();
      } catch (e) {
        console.warn('[Push] unavailable', e); // e.g. Firebase not configured in this build
      }
    })();
    return () => { cancelled = true; PushNotifications.removeAllListeners().catch(() => {}); };
  }, [linked, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  async function link(e) {
    e.preventDefault();
    setSubmitting(true); setError('');
    try {
      const res = await mobileApi.post('/mobile/link', form);
      store.set(MOBILE_TOKEN_KEY, res.data.token);
      setStatus(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || t('m.netError'));
    } finally {
      setSubmitting(false);
    }
  }

  if (booting) {
    return (
      <Shell>
        <div className="grid place-items-center py-24 text-teal-400">
          <Loader2 className="h-7 w-7 animate-spin" aria-hidden /><span className="sr-only">{t('m.loading')}</span>
        </div>
      </Shell>
    );
  }

  // ── Not linked yet ──
  if (!status) {
    return (
      <Shell>
        <section className="pt-4 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-teal-100 text-teal-600 shadow-[0_12px_30px_rgba(13,148,136,0.18)]">
            <Stethoscope className="h-7 w-7" aria-hidden />
          </span>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-gray-900">{t('m.trackTitle')}</h1>
          <p className="mx-auto mt-2 max-w-xs text-sm text-gray-500">{t('m.trackDesc')}</p>
        </section>
        <form onSubmit={link} className={`${CARD} space-y-4 p-5`}>
          {error && <p role="alert" className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-100">{error}</p>}
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-teal-600">{t('m.refCode')}</span>
            <div className="relative">
              <Hash className="absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-400" aria-hidden />
              <input required autoCapitalize="characters" autoCorrect="off" placeholder="MQ-2026-1234" value={form.reference}
                onChange={(e) => setForm({ ...form, reference: e.target.value.toUpperCase() })} className={`${inputCls} font-mono tracking-wide`} />
            </div>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-teal-600">{t('m.phone')}</span>
            <div className="relative">
              <Phone className="absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-400" aria-hidden />
              <input required type="tel" inputMode="tel" placeholder={t('m.phonePH')} value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} />
            </div>
          </label>
          <button disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-600 hover:bg-teal-700 py-3.5 text-base font-semibold text-white shadow-lg shadow-teal-200 transition active:scale-[0.98] disabled:opacity-60">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {submitting ? t('m.connecting') : t('m.connect')}
          </button>
        </form>
      </Shell>
    );
  }

  // ── Linked: booking + queue ──
  const q = status.queue;
  const phaseKey = status.status === 'CANCELLED' || status.status === 'NO_SHOW' ? status.status : (q?.status ?? status.status);
  const phase = PHASE[phaseKey];
  const active = phaseKey === 'WAITING' || phaseKey === 'CALLED';
  const showPosition = !!q?.position && (active || phaseKey === 'IN_CONSULTATION');
  const caption = {
    BOOKED: t('m.cap.BOOKED'),
    WAITING: q?.ahead === 0 ? t('m.cap.next', { n: q?.ticketNumber }) : t('m.cap.ahead', { count: q?.ahead, n: q?.ticketNumber }),
    IN_CONSULTATION: t('m.cap.IN_CONSULTATION'),
    COMPLETED: t('m.cap.COMPLETED'),
    CANCELLED: q ? t('m.cap.CANCELLED_TICKET') : t('m.cap.CANCELLED'),
    NO_SHOW: t('m.cap.NO_SHOW'),
  }[phaseKey];
  const when = `${new Date(`${status.date}T00:00`).toLocaleDateString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' })}${status.time ? ` · ${status.time}` : ''}`;

  return (
    <Shell live={!!connected}>
      {banner && (
        <button onClick={() => setBanner('')} className="flex w-full items-start gap-3 rounded-2xl bg-teal-600 p-4 text-start text-sm font-medium text-white shadow-lg shadow-teal-200">
          <Bell className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{banner}</span>
        </button>
      )}

      {/* Doctor + patient */}
      <section className={`${CARD} p-4`}>
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-100 text-base font-bold text-teal-700">{initials(status.doctorName)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold text-gray-900">{status.doctorName}</p>
            <p className="truncate text-sm text-gray-500">{status.departmentName}</p>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-2 border-t border-teal-50 pt-3 text-sm text-gray-500">
          <User className="h-4 w-4 text-teal-400" aria-hidden />{t('m.patient')}
          <span className="min-w-0 truncate font-semibold text-gray-900">{status.patientName}</span>
        </p>
      </section>

      {/* Status + queue number */}
      <section className="flex flex-col items-center py-2 text-center" aria-live="polite">
        <span className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ${phase.tone}`}>
          {phase.pulse && (
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
            </span>
          )}
          {t(`m.phase.${phaseKey}`)}
        </span>

        <div className="relative mt-5 grid aspect-square w-[min(66vw,16rem)] place-items-center">
          <div className={`absolute inset-0 rounded-full bg-gradient-to-br from-teal-200 via-teal-100 to-white shadow-[0_20px_50px_rgba(13,148,136,0.18)] ${phaseKey === 'CALLED' ? 'animate-pulse' : ''}`} />
          <div className="absolute inset-[9%] rounded-full bg-white shadow-inner ring-1 ring-teal-100" />
          <div className="relative">
            {/* Waiting, called or in consultation: the place in line (counts down to #1 and stays #1). The ticket number is its own row below. */}
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-600">{showPosition ? t('m.yourPosition') : t('m.queueNumber')}</p>
            <p className={`text-[clamp(3.5rem,20vw,5.75rem)] font-extrabold leading-none tracking-tight ${q ? 'text-teal-700' : 'text-teal-200'}`}>
              {q ? `#${showPosition ? q.position : q.ticketNumber}` : '—'}
            </p>
          </div>
        </div>

        {phaseKey === 'CALLED' ? (
          <p className="mt-5 w-full rounded-2xl bg-amber-100 p-3.5 text-base font-bold text-amber-900">{t('m.itsYourTurn', { dr: status.doctorName })}</p>
        ) : (
          <p className="mt-4 max-w-xs text-sm text-gray-600">{caption}</p>
        )}
      </section>

      {q && (
        <div className="grid grid-cols-3 gap-2.5">
          <Stat icon={Users} label={t('m.ahead')} value={active ? q.ahead : '—'} />
          <Stat icon={Clock} label={t('m.estWait')} value={active ? (q.estWaitMins ? t('m.min', { n: q.estWaitMins }) : t('m.none')) : '—'} />
          <Stat icon={Activity} label={t('m.status')} value={t(`m.short.${phaseKey}`)} />
        </div>
      )}

      {phase.step !== undefined && <Stepper step={phase.step} />}

      <section className={`${CARD} divide-y divide-teal-50 p-1`}>
        <Row icon={CalendarDays} label={t('m.appointment')} value={when} />
        <Row icon={Building2} label={t('m.department')} value={status.departmentName} />
        {q && <Row icon={Ticket} label={t('m.ticketNumber')} value={`#${q.ticketNumber}`} />}
        {q?.urgent && <Row icon={Activity} label={t('m.priority')} value={t('priority.urgent')} />}
        <Row icon={Hash} label={t('m.reference')} value={status.reference} mono />
      </section>

      {phaseKey === 'COMPLETED' && q && !q.feedbackGiven && (
        <FeedbackForm
          submit={(p) => mobileApi.post('/mobile/feedback', p)}
          onDone={() => setStatus((s) => ({ ...s, queue: { ...s.queue, feedbackGiven: true } }))}
        />
      )}

      <section className={`${CARD} p-4`} aria-label={T('My prescriptions')}>
        <h2 className="mb-3 text-base font-semibold text-gray-900">{T('My prescriptions')}</h2>
        <PatientPrescriptions load={loadPrescriptions} canPrint={false} />
      </section>

      <button onClick={unlink} className="mx-auto flex items-center gap-2 rounded-full px-4 py-3 text-sm font-medium text-teal-700 active:bg-teal-100">
        <RefreshCw className="h-4 w-4" aria-hidden />{t('m.otherBooking')}
      </button>
    </Shell>
  );
}
