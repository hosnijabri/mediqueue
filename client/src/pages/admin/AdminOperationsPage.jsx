/**
 * Daily Operations — the one staff page for the day: appointment calendar (one column per doctor)
 * + live queue + walk-in registration. Route: /admin/operations
 *
 * Replaces the separate Daily Agenda and Queue Monitor pages and reuses their endpoints:
 *   GET   /api/admin/agenda?date                      schedule + arrived patients (waiting / called / in consult)
 *   GET   /api/admin/queue?date                       every ticket of the day (finished list)
 *   PATCH /api/admin/agenda/reservations/:id          check in · no-show · cancel an appointment
 *   PATCH /api/admin/queue/tickets/:id/status         call · start · done · back to waiting · cancel · restore
 *   POST  /api/admin/queue/walkin                     walk-in ticket
 * Reservations (booked, reference code) and tickets (checked in, queue number) stay separate.
 */

import { useEffect, useState, useCallback } from 'react';
import { format, addDays, parseISO } from 'date-fns';
import api from '../../config/apiClient';
import Modal from '../../components/admin/Modal';
import PriorityControl from '../../components/common/PriorityControl';
import { useSocket } from '../../context/SocketContext';

import { T } from '../../i18n/adminDict';
const PX_PER_MIN = 3; // a 15-minute appointment is 45px tall
const SLOT = 15;
const COL_MIN_WIDTH = 230;
const HATCH = 'repeating-linear-gradient(45deg, rgba(0,0,0,0.04) 0 6px, transparent 6px 12px)';

// One colour per status, used by the calendar, the queue and the summary.
const STATUS = {
  BOOKED:     { label: 'Booked',     chip: 'bg-blue-50 border-blue-200 text-blue-800',       dot: 'bg-blue-500',   bar: 'border-s-blue-500' },
  CHECKED_IN: { label: 'Waiting',    chip: 'bg-amber-50 border-amber-200 text-amber-800',    dot: 'bg-amber-500',  bar: 'border-s-amber-500' },
  CALLED:     { label: 'Called',     chip: 'bg-violet-50 border-violet-200 text-violet-800', dot: 'bg-violet-500', bar: 'border-s-violet-500' },
  IN_CONSULT: { label: 'In consult', chip: 'bg-teal-50 border-teal-200 text-teal-800',       dot: 'bg-teal-500',   bar: 'border-s-teal-500' },
  COMPLETED:  { label: 'Completed',  chip: 'bg-green-50 border-green-200 text-green-800',    dot: 'bg-green-500',  bar: 'border-s-green-500' },
  CANCELLED:  { label: 'Cancelled',  chip: 'bg-red-50 border-red-200 text-red-700',          dot: 'bg-red-500',    bar: 'border-s-red-400' },
  NO_SHOW:    { label: 'No-show',    chip: 'bg-gray-100 border-gray-300 text-gray-600',      dot: 'bg-gray-400',   bar: 'border-s-gray-400' },
};
const TICKET_STATUS = { WAITING: 'CHECKED_IN', CALLED: 'CALLED', IN_CONSULTATION: 'IN_CONSULT', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED' };

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fmtTime = (t) => format(new Date(`2000-01-01T${t}`), t.endsWith(':00') ? 'h a' : 'h:mm a');
const ymd = (d) => format(d, 'yyyy-MM-dd');
const initials = (name) => (name || '?').split(' ').filter((w) => !w.endsWith('.')).map((w) => w[0]).slice(0, 2).join('');
const waited = (iso, now) => {
  const m = Math.max(0, Math.floor((now - new Date(iso)) / 60000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
};

function StatusBadge({ status }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${s.chip}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />{T(s.label)}
    </span>
  );
}

const BTN = {
  primary: 'bg-teal-600 text-white hover:bg-teal-700',
  success: 'bg-green-600 text-white hover:bg-green-700',
  soft:    'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50',
  danger:  'bg-white text-red-600 border border-red-200 hover:bg-red-50',
};
function Btn({ kind = 'soft', className = '', ...p }) {
  return <button {...p} className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 ${BTN[kind]} ${className}`} />;
}

const Row = ({ k, v }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm"><span className="text-gray-500">{k}</span><span className="font-medium text-gray-900 text-end">{v}</span></div>
);

// ── Appointment details + actions ─────────────────────────────────────────
function AppointmentModal({ appt, doctor, date, busy, onAction, onClose }) {
  const future = date > ymd(new Date());
  return (
    <Modal title={appt.patientName} onClose={onClose}>
      <div className="divide-y divide-gray-100 mb-4">
        <Row k="Status" v={<StatusBadge status={appt.status} />} />
        <Row k="Doctor" v={doctor.fullName} />
        <Row k="When" v={`${format(parseISO(date), 'EEE, MMM d')} · ${appt.time ? fmtTime(appt.time) : 'No time set'}`} />
        <Row k="Phone" v={appt.phone || '—'} />
        <Row k="Reference" v={appt.reference} />
        {appt.ticketNumber != null && <Row k="Queue number" v={`#${appt.ticketNumber}`} />}
      </div>
      {appt.status === 'BOOKED' ? (
        <div className="space-y-2">
          <button disabled={busy} onClick={() => onAction('check_in')}
            className="w-full py-2.5 bg-teal-600 text-white rounded-xl text-sm font-semibold hover:bg-teal-700 disabled:opacity-40 transition-colors">
            {T("Check in patient")}
          </button>
          <div className="flex gap-2">
            <button disabled={busy || future} onClick={() => onAction('no_show')}
              className="flex-1 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40">
              {T("Mark no-show")}
            </button>
            <button disabled={busy} onClick={() => window.confirm('Cancel this appointment? The time slot becomes free again.') && onAction('cancel')}
              className="flex-1 py-2 border border-red-200 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-40">
              {T("Cancel appointment")}
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-gray-400 text-center">
          {appt.status === 'CHECKED_IN' || appt.status === 'IN_CONSULT' ? 'Manage this patient from the live queue.' : 'No further actions.'}
        </p>
      )}
    </Modal>
  );
}

// ── Walk-in registration ──────────────────────────────────────────────────
function WalkInModal({ doctors, defaultDoctorId, onDone, onClose }) {
  const [form, setForm] = useState({ doctorId: defaultDoctorId, patientName: '', patientPhone: '', priority: 'STANDARD' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const field = 'w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 outline-none';
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (!form.doctorId || !form.patientName.trim()) { setErr('Doctor and patient name are required.'); return; }
    setBusy(true); setErr('');
    try { await api.post('/api/admin/queue/walkin', form); onDone(); }
    catch (ex) { setErr(ex.response?.data?.message || 'Failed to create walk-in ticket.'); setBusy(false); }
  }

  return (
    <Modal title={T("Register walk-in patient")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {err && <p className="text-red-600 text-sm p-3 bg-red-50 rounded-xl">{err}</p>}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">{T("Doctor *")}</label>
          <select value={form.doctorId} onChange={set('doctorId')} className={field}>
            <option value="">{T("Select doctor…")}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName} — {d.departmentName}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">{T("Patient full name *")}</label>
          <input value={form.patientName} onChange={set('patientName')} placeholder={T("Patient name")} className={field} />
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1">{T("Phone number")}</label>
          <input type="tel" value={form.patientPhone} onChange={set('patientPhone')} placeholder="+216 XX XXX XXX" className={field} />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">{T("Cancel")}</button>
          <button type="submit" disabled={busy} className="flex-1 py-2.5 bg-teal-600 text-white rounded-xl text-sm font-semibold hover:bg-teal-700 disabled:opacity-50">
            {busy ? 'Adding…' : 'Issue ticket'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ── One patient in the live queue ─────────────────────────────────────────
function TicketCard({ t, now, busy, onSet, onChanged }) {
  const s = TICKET_STATUS[t.status];
  const go = (status, confirmMsg) => () => (!confirmMsg || window.confirm(confirmMsg)) && onSet(t.id, status);
  return (
    <div className={`border border-gray-200 border-s-4 rounded-xl p-3 bg-white ${STATUS[s].bar}`}>
      <div className="flex items-start gap-3">
        <span className="text-xl font-extrabold text-teal-600 leading-none pt-0.5 min-w-[2.5rem]">#{t.ticketNumber}</span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-gray-900 text-sm truncate">{t.patientName}</p>
          <p className="text-xs text-gray-500 truncate">{t.doctorName} · {t.isWalkIn ? 'Walk-in' : t.scheduledTime ? fmtTime(t.scheduledTime) : 'No time'}</p>
        </div>
        <div className="text-end shrink-0">
          <StatusBadge status={s} />
          {t.checkedInAt && ['WAITING', 'CALLED'].includes(t.status) && <p className="text-[11px] text-gray-500 mt-1">Waiting {waited(t.checkedInAt, now)}</p>}
          {t.checkedInAt && t.status === 'IN_CONSULTATION' && <p className="text-[11px] text-gray-500 mt-1">Here {waited(t.checkedInAt, now)}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mt-2.5">
        {t.status === 'WAITING' && <>
          <Btn kind="primary" disabled={busy} onClick={go('IN_CONSULTATION')}>{T("Start consult")}</Btn>
          <Btn disabled={busy} onClick={go('CALLED')}>{T("Call")}</Btn>
          <Btn kind="danger" disabled={busy} onClick={go('CANCELLED', `Cancel ticket #${t.ticketNumber}?`)}>{T("Cancel")}</Btn>
        </>}
        {t.status === 'CALLED' && <>
          <Btn kind="primary" disabled={busy} onClick={go('IN_CONSULTATION')}>{T("Start consult")}</Btn>
          <Btn disabled={busy} onClick={go('WAITING')}>{T("Back to waiting")}</Btn>
          <Btn kind="danger" disabled={busy} onClick={go('CANCELLED', `Cancel ticket #${t.ticketNumber}?`)}>{T("Cancel")}</Btn>
        </>}
        {t.status === 'IN_CONSULTATION' && <>
          <Btn kind="success" disabled={busy} onClick={go('COMPLETED')}>{T("Mark done")}</Btn>
          <Btn disabled={busy} onClick={go('WAITING')}>{T("Back to waiting")}</Btn>
        </>}
        {t.status === 'CANCELLED' && <Btn disabled={busy} onClick={go('WAITING')}>{T("Restore to waiting")}</Btn>}
      </div>
      <PriorityControl ticket={t} onChanged={onChanged} />
    </div>
  );
}

function Stat({ label, value, dot }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wide"><span className={`w-2 h-2 rounded-full ${dot}`} />{label}</p>
      <p className="text-xl font-bold text-gray-900 leading-tight mt-0.5">{value}</p>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────
export default function AdminOperationsPage() {
  const socket = useSocket()?.socket;
  const [date, setDate] = useState(ymd(new Date()));
  const [doctorId, setDoctorId] = useState(''); // '' = all doctors
  const [data, setData] = useState(null);       // agenda: doctors, appointments, arrived queue, walk-in estimate
  const [days, setDays] = useState([]);         // queue monitor: every ticket of the day
  const [error, setError] = useState('');
  const [now, setNow] = useState(new Date());
  const [showCancelled, setShowCancelled] = useState(false);
  const [showFinished, setShowFinished] = useState(false);
  const [view, setView] = useState('schedule'); // small screens only: schedule | queue
  const [selected, setSelected] = useState(null);
  const [walkIn, setWalkIn] = useState(false);
  const [busy, setBusy] = useState(null);

  const isToday = date === ymd(now);

  const load = useCallback(() => {
    Promise.all([
      api.get('/api/admin/agenda', { params: { date } }),
      api.get('/api/admin/queue', { params: { date: `${date}T00:00:00` } }),
    ])
      .then(([a, q]) => { setData(a.data.data); setDays(q.data.data || []); setError(''); })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load daily operations.'));
  }, [date]);

  useEffect(() => { setData(null); load(); }, [load]);
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(i);
  }, []);
  useEffect(() => {
    if (!socket) return;
    socket.on('queue_updated', load);
    socket.on('reservation_created', load);
    return () => { socket.off('queue_updated', load); socket.off('reservation_created', load); };
  }, [socket, load]);

  async function act(id, request) {
    setBusy(id); setError('');
    try { await request(); load(); }
    catch (err) { setError(err.response?.data?.message || 'Action failed.'); }
    finally { setBusy(null); setSelected(null); }
  }
  const setTicket = (ticketId, status) => act(ticketId, () => api.patch(`/api/admin/queue/tickets/${ticketId}/status`, { status }));
  const setAppt = (id, action) => act(id, () => api.patch(`/api/admin/agenda/reservations/${id}`, { action }));

  // ── derived, all filtered by the shared doctor filter ──
  const allDoctors = data?.doctors || [];
  const doctors = doctorId ? allDoctors.filter((d) => d.id === doctorId) : allDoctors;
  const mine = (t) => !doctorId || t.doctorId === doctorId;
  const queue = (data?.queue || []).filter(mine);
  const inConsult = queue.filter((t) => t.status === 'IN_CONSULTATION');
  const called = queue.filter((t) => t.status === 'CALLED');
  const waiting = queue.filter((t) => t.status === 'WAITING');
  const finished = days
    .flatMap((d) => d.QueueTicket.map((t) => ({
      id: t.id, ticketNumber: t.ticketNumber, status: t.status, doctorId: d.id, doctorName: d.User?.fullName,
      patientName: t.Patient?.fullName, isWalkIn: !t.reservationId,
      scheduledTime: t.Reservation ? format(new Date(t.Reservation.scheduledAt), 'HH:mm') : null,
      arrived: !t.Reservation || t.Reservation.status === 'CHECKED_IN', // hides tickets of never-arrived bookings
    })))
    .filter((t) => mine(t) && t.arrived && ['COMPLETED', 'CANCELLED'].includes(t.status));
  const appts = doctors.flatMap((d) => d.appointments);
  const stats = {
    appointments: appts.filter((a) => a.status !== 'CANCELLED').length,
    completed: finished.filter((t) => t.status === 'COMPLETED').length,
    cancelled: appts.filter((a) => a.status === 'CANCELLED').length + finished.filter((t) => t.status === 'CANCELLED' && t.isWalkIn).length,
  };
  const cancelledCount = appts.filter((a) => a.status === 'CANCELLED').length;

  // visible time range: working hours of the shown doctors + any appointment outside them
  const mins = doctors.flatMap((d) => [
    ...(d.hours.start ? [toMin(d.hours.start), toMin(d.hours.end)] : []),
    ...d.appointments.filter((a) => a.time).flatMap((a) => [toMin(a.time), toMin(a.time) + SLOT]),
  ]);
  const startMin = mins.length ? Math.floor(Math.min(...mins) / 60) * 60 : 8 * 60;
  const endMin = mins.length ? Math.ceil(Math.max(...mins) / 60) * 60 : 18 * 60;
  const height = (endMin - startMin) * PX_PER_MIN;
  const y = (m) => (m - startMin) * PX_PER_MIN;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = isToday && nowMin >= startMin && nowMin <= endMin;
  const lines = Array.from({ length: (endMin - startMin) / SLOT + 1 }, (_, i) => startMin + i * SLOT);
  const lineCls = (m) => (m % 60 === 0 ? 'border-gray-300' : m % 30 === 0 ? 'border-gray-200' : 'border-gray-100');

  const onSet = (id, status) => setTicket(id, status);
  const group = (title, list, status) => list.length > 0 && (
    <div>
      <h3 className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">
        <span className={`w-2 h-2 rounded-full ${STATUS[status].dot}`} />{title} <span className="text-gray-400">{list.length}</span>
      </h3>
      <div className="space-y-2.5">{list.map((t) => <TicketCard key={t.id} t={t} now={now} busy={busy === t.id} onSet={onSet} onChanged={load} />)}</div>
    </div>
  );

  return (
    <div>
      {/* ── Header: title, shared date + doctor filters ── */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 mb-4">
        <div className="me-auto">
          <h1 className="text-2xl font-bold text-gray-900">{T("Daily Operations")}</h1>
          <p className="text-sm text-gray-500">{format(parseISO(date), 'EEEE, MMMM d')}{isToday && <span className="ms-2 px-2 py-0.5 bg-teal-100 text-teal-700 text-xs font-semibold rounded-md">{T("Today")}</span>}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <button aria-label={T("Previous day")} onClick={() => setDate(ymd(addDays(parseISO(date), -1)))} className="px-3 py-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50">‹</button>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white text-gray-700 focus:ring-2 focus:ring-teal-500 outline-none" />
            <button aria-label={T("Next day")} onClick={() => setDate(ymd(addDays(parseISO(date), 1)))} className="px-3 py-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50">›</button>
            <button disabled={isToday} onClick={() => setDate(ymd(new Date()))} className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50 disabled:opacity-40">{T("Today")}</button>
          </div>
          <select aria-label={T("Doctor filter")} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white text-gray-700 focus:ring-2 focus:ring-teal-500 outline-none">
            <option value="">{T("All doctors")}</option>
            {allDoctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
          </select>
          <button onClick={() => setWalkIn(true)} className="px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-xl hover:bg-teal-700 transition-colors shadow-sm">{T("+ Walk-in")}</button>
        </div>
      </div>

      {/* ── Daily summary ── */}
      <div className="grid grid-cols-3 lg:grid-cols-6 gap-2.5 mb-5">
        <Stat label={T("Appointments")} value={stats.appointments} dot={STATUS.BOOKED.dot} />
        <Stat label={T("Waiting")} value={waiting.length} dot={STATUS.CHECKED_IN.dot} />
        <Stat label={T("Called")} value={called.length} dot={STATUS.CALLED.dot} />
        <Stat label={T("In consult")} value={inConsult.length} dot={STATUS.IN_CONSULT.dot} />
        <Stat label={T("Completed")} value={stats.completed} dot={STATUS.COMPLETED.dot} />
        <Stat label={T("Cancelled")} value={stats.cancelled} dot={STATUS.CANCELLED.dot} />
      </div>

      {error && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-xl text-sm">{error}</div>}

      {/* Small screens: switch between schedule and queue */}
      <div className="xl:hidden grid grid-cols-2 gap-1 p-1 mb-4 bg-gray-100 rounded-xl text-sm font-semibold">
        {[['schedule', 'Schedule', appts.length], ['queue', 'Live queue', queue.length]].map(([k, label, n]) => (
          <button key={k} onClick={() => setView(k)} className={`py-2 rounded-lg transition-colors ${view === k ? 'bg-teal-600 text-white shadow-sm' : 'text-gray-600'}`}>
            {label} <span className={`ms-1 px-1.5 rounded-full text-xs ${view === k ? 'bg-white/25' : 'bg-gray-200'}`}>{n}</span>
          </button>
        ))}
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
        {/* ── Calendar ── */}
        <section className={`${view === 'schedule' ? 'block' : 'hidden'} xl:block min-w-0`}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3 text-xs text-gray-500">
            {['BOOKED', 'CHECKED_IN', 'CALLED', 'IN_CONSULT', 'COMPLETED', 'NO_SHOW'].map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-full ${STATUS[k].dot}`} />{T(STATUS[k].label)}</span>
            ))}
            <button onClick={() => setShowCancelled((v) => !v)}
              className={`ms-auto px-3 py-1.5 border rounded-lg font-medium ${showCancelled ? 'bg-red-50 border-red-200 text-red-700' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              {showCancelled ? 'Hide' : 'Show'} cancelled ({cancelledCount})
            </button>
          </div>

          {!data ? (
            <div className="text-gray-400 text-center py-20">{T("Loading…")}</div>
          ) : doctors.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-gray-400">{T("No active doctors.")}</div>
          ) : (
            <div className="overflow-auto max-h-[72vh] bg-white rounded-2xl border border-gray-200 shadow-sm">
              <div className="grid w-full" style={{ gridTemplateColumns: `60px repeat(${doctors.length}, minmax(${COL_MIN_WIDTH}px, 1fr))`, minWidth: 60 + doctors.length * COL_MIN_WIDTH }}>
                <div className="sticky top-0 start-0 z-30 bg-white border-b border-gray-300" />
                {doctors.map((d) => {
                  const noTime = d.appointments.filter((a) => !a.time && (showCancelled || a.status !== 'CANCELLED'));
                  const count = d.appointments.filter((a) => a.status !== 'CANCELLED').length;
                  return (
                    <div key={d.id} className="sticky top-0 z-20 bg-white border-b border-s border-gray-300 px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 shrink-0 rounded-full bg-teal-100 text-teal-700 text-xs font-bold flex items-center justify-center">{initials(d.fullName)}</div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-900 text-sm truncate">{d.fullName}</p>
                          <p className="text-xs text-gray-500 truncate">
                            {d.departmentName} · {d.hours.available ? `${fmtTime(d.hours.start)} – ${fmtTime(d.hours.end)}` : (d.hours.reason || 'Unavailable')}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-gray-500 bg-gray-100 rounded-md px-1.5 py-0.5" title={T("Appointments")}>{count}</span>
                      </div>
                      {noTime.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          <span className="text-[11px] text-gray-400">{T("No time set:")}</span>
                          {noTime.map((a) => (
                            <button key={a.id} onClick={() => setSelected({ appt: a, doctor: d })} className={`text-[11px] border rounded px-1.5 ${STATUS[a.status].chip}`}>{a.patientName}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* time gutter: bold hours, lighter half-hours */}
                <div className="sticky start-0 z-10 bg-white relative" style={{ height }}>
                  {lines.filter((m) => m % 30 === 0).map((m) => (
                    <span key={m} className={`absolute end-2 whitespace-nowrap ${m % 60 === 0 ? 'text-xs font-semibold text-gray-700' : 'text-[11px] text-gray-400'} ${m === startMin ? 'translate-y-1' : '-translate-y-1/2'}`} style={{ top: y(m) }}>
                      {fmtTime(hhmm(m))}
                    </span>
                  ))}
                  {showNow && (
                    <span className="absolute end-1 -translate-y-1/2 px-1.5 py-0.5 rounded bg-red-500 text-white text-[11px] font-semibold z-10" style={{ top: y(nowMin) }}>
                      {format(now, 'h:mm a')}
                    </span>
                  )}
                </div>

                {/* doctor columns */}
                {doctors.map((d) => {
                  const hs = d.hours.available ? [toMin(d.hours.start), toMin(d.hours.end)] : null;
                  const off = hs ? [[startMin, hs[0]], [hs[1], endMin]] : [[startMin, endMin]];
                  return (
                    <div key={d.id} className="relative border-s border-gray-300" style={{ height }}>
                      {off.filter(([a, b]) => b > a).map(([a, b]) => (
                        <div key={a} className="absolute inset-x-0 bg-gray-50" style={{ top: y(a), height: (b - a) * PX_PER_MIN, backgroundImage: HATCH }} />
                      ))}
                      {lines.map((m) => m !== startMin && m !== endMin && (
                        <div key={m} className={`absolute inset-x-0 border-t ${lineCls(m)}`} style={{ top: y(m) }} />
                      ))}
                      {d.appointments
                        .filter((a) => a.time && (showCancelled || a.status !== 'CANCELLED'))
                        .map((a) => {
                          const s = STATUS[a.status];
                          return (
                            <button key={a.id} onClick={() => setSelected({ appt: a, doctor: d })}
                              title={`${a.patientName} · ${T(s.label)} · ${a.reference}`}
                              className={`absolute start-1.5 end-1.5 z-[5] border border-s-4 rounded-lg px-2 py-1 text-start shadow-sm hover:brightness-95 overflow-hidden ${s.chip} ${s.bar}`}
                              style={{ top: y(toMin(a.time)) + 2, height: SLOT * PX_PER_MIN - 4 }}>
                              <span className="flex items-center justify-between gap-2 text-[11px] font-semibold leading-tight">
                                <span>{fmtTime(a.time)} · {T(s.label)}</span>
                                {a.ticketNumber != null && <span>#{a.ticketNumber}</span>}
                              </span>
                              <span className={`block text-xs font-semibold truncate leading-snug ${a.status === 'CANCELLED' ? 'line-through' : ''}`}>{a.patientName}</span>
                            </button>
                          );
                        })}
                      {showNow && <div className="absolute inset-x-0 border-t-2 border-red-400 z-[6] pointer-events-none" style={{ top: y(nowMin) }} />}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* ── Live queue ── */}
        <aside className={`${view === 'queue' ? 'block' : 'hidden'} xl:block`}>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-3">
              <h2 className="font-bold text-gray-900 text-sm">{T("Live queue")} <span className="ms-1 text-gray-400 font-semibold">{queue.length}</span></h2>
              {data?.walkIn && !doctorId && (
                <span className="text-xs text-gray-500">{T("Walk-in wait")} <span className="font-bold text-gray-900">{data.walkIn.mins === 0 ? 'none' : `~${data.walkIn.mins} min`}</span></span>
              )}
            </div>
            <div className="p-4 space-y-5 max-h-[72vh] overflow-y-auto">
              {queue.length === 0 && <p className="text-sm text-gray-400 text-center py-8">{T("Nobody in the queue. Check patients in from the calendar.")}</p>}
              {group('In consultation', inConsult, 'IN_CONSULT')}
              {group('Called', called, 'CALLED')}
              {group('Waiting', waiting, 'CHECKED_IN')}

              {finished.length > 0 && (
                <div className="border-t border-gray-100 pt-4">
                  <button onClick={() => setShowFinished((v) => !v)} className="w-full flex items-center justify-between text-xs font-bold text-gray-500 uppercase tracking-wide">
                    <span>{T("Finished today")} <span className="text-gray-400">{finished.length}</span></span><span>{showFinished ? '▲' : '▼'}</span>
                  </button>
                  {showFinished && (
                    <div className="mt-3 space-y-2.5">
                      {finished.map((t) => t.status === 'CANCELLED'
                        ? <TicketCard key={t.id} t={t} now={now} busy={busy === t.id} onSet={onSet} onChanged={load} />
                        : (
                          <div key={t.id} className={`flex items-center gap-3 border border-gray-200 border-s-4 rounded-xl px-3 py-2 ${STATUS.COMPLETED.bar}`}>
                            <span className="text-base font-extrabold text-teal-600 min-w-[2.5rem]">#{t.ticketNumber}</span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-gray-900 truncate">{t.patientName}</p>
                              <p className="text-xs text-gray-500 truncate">{t.doctorName}</p>
                            </div>
                            <StatusBadge status="COMPLETED" />
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {selected && (
        <AppointmentModal
          appt={selected.appt} doctor={selected.doctor} date={date}
          busy={busy === selected.appt.id}
          onAction={(action) => setAppt(selected.appt.id, action)}
          onClose={() => setSelected(null)}
        />
      )}
      {walkIn && (
        <WalkInModal doctors={allDoctors} defaultDoctorId={doctorId} onClose={() => setWalkIn(false)} onDone={() => { setWalkIn(false); load(); }} />
      )}
    </div>
  );
}
