/**
 * Doctor Availability Calendar (month / week / day).
 * Used at /admin/calendar (ADMIN) and /doctor/calendar (DOCTOR + ADMIN).
 * Admins see every doctor. A signed-in doctor opens on their own schedule and can switch to all doctors;
 * the API is unchanged: everyone can read schedules, editing is limited server-side to admin or the doctor themself.
 *
 * Colours: availability = teal (working) / violet (custom hours) / amber (unavailable);
 *          appointments = solid indigo; booking outside availability = red.
 */

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  format, addDays, addWeeks, addMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  eachDayOfInterval, isSameMonth, isToday,
} from 'date-fns';
import apiClient from '../../config/apiClient';
import Modal from '../../components/admin/Modal';

import { T } from '../../i18n/adminDict';
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const ymd = (d) => format(d, 'yyyy-MM-dd');
const inputCls = 'px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500';

// Mirrors server dayAvailability(): exception > weekly; no weekly schedule = unrestricted.
function availability(doc, dateStr) {
  const ex = doc.exceptions.find((e) => e.date === dateStr);
  if (ex) return ex.isAvailable
    ? { available: true, start: ex.startTime, end: ex.endTime, exception: ex }
    : { available: false, exception: ex };
  if (doc.weekly.length === 0) return { available: true, unrestricted: true };
  const w = doc.weekly.find((s) => s.dayOfWeek === new Date(`${dateStr}T00:00`).getDay());
  return w ? { available: true, start: w.startTime, end: w.endTime } : { available: false };
}

const isConflict = (r, a) =>
  !a.available || (!a.unrestricted && r.time !== '00:00' && (r.time < a.start || r.time >= a.end));

function dayEntries(doctors, dateStr) {
  return doctors
    .map((doc) => {
      const a = availability(doc, dateStr);
      const res = doc.reservations.filter((r) => r.date === dateStr);
      return { doc, a, res, conflicts: res.filter((r) => isConflict(r, a)).length };
    })
    .filter((e) => (e.a.available && !e.a.unrestricted) || e.a.exception || e.res.length);
}

function EntryChip({ e, compact }) {
  const tone = e.conflicts ? 'bg-red-50 text-red-700 border-red-200'
    : !e.a.available ? 'bg-amber-50 text-amber-700 border-amber-200 line-through'
    : e.a.exception ? 'bg-violet-50 text-violet-700 border-violet-200'
    : 'bg-teal-50 text-teal-700 border-teal-200';
  return (
    <div className={`text-xs border rounded-lg px-1.5 py-0.5 truncate ${tone}`}
      title={`${e.doc.fullName} · ${e.a.available ? `${e.a.start || ''}–${e.a.end || ''}` : 'Unavailable'}${e.a.exception?.reason ? ` · ${e.a.exception.reason}` : ''}`}>
      {e.doc.fullName}{!compact && e.a.available && e.a.start ? ` ${e.a.start}–${e.a.end}` : ''}
      {e.res.length > 0 && ` · ${e.res.length}📅`}{e.conflicts > 0 && ' ⚠'}
    </div>
  );
}

// ── Weekly agenda pieces ──────────────────────────────────────────────────
const PX_PER_MIN = 2; // a 15-minute booking is 30px tall
const SLOT_MIN = 15;
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const h12 = (m) => format(new Date(2000, 0, 1, Math.floor(m / 60), m % 60), m % 60 ? 'h:mm a' : 'h a');

// Availability pill: what the doctor's day looks like (not an appointment).
function AvailPill({ a }) {
  const tone = !a.available ? 'bg-amber-50 text-amber-800 border-amber-200'
    : a.exception ? 'bg-violet-50 text-violet-700 border-violet-200'
    : a.unrestricted ? 'bg-gray-50 text-gray-500 border-gray-200'
    : 'bg-teal-50 text-teal-700 border-teal-200';
  const text = !a.available ? 'Unavailable' : a.unrestricted ? 'No schedule set' : `${a.start} – ${a.end}${a.exception ? ' · custom' : ''}`;
  return (
    <span className={`inline-block text-xs font-semibold border rounded-full px-2 py-0.5 ${tone}`}>
      {text}{a.exception?.reason && <span className="font-normal"> · {a.exception.reason}</span>}
    </span>
  );
}

// Appointment row: solid indigo accent so it never reads as availability.
function ApptRow({ r, a }) {
  const bad = isConflict(r, a);
  return (
    <div className={`flex items-center gap-2 border border-s-4 rounded-lg px-2.5 py-1.5 text-sm ${bad ? 'bg-red-50 border-red-200 border-s-red-500 text-red-700' : 'bg-indigo-50 border-indigo-200 border-s-indigo-600 text-indigo-900'}`}>
      <span className="font-bold tabular-nums">{r.time !== '00:00' ? h12(toMin(r.time)) : 'Any time'}</span>
      <span className="min-w-0 flex-1 truncate">{r.patientName || 'Booked'}{r.reference && <span className="opacity-60"> · {r.reference}</span>}</span>
      {r.status === 'CHECKED_IN' && <span className="text-[11px] font-semibold">{T("Arrived")}</span>}
      {bad && <span className="text-[11px] font-semibold">{T("⚠ outside hours")}</span>}
    </div>
  );
}

function DayHeader({ day, onClick, children }) {
  return (
    <button onClick={onClick} className="w-full text-start flex items-center gap-2">
      <span className={`text-sm font-bold w-7 h-7 flex items-center justify-center rounded-full ${isToday(day) ? 'bg-teal-600 text-white' : 'text-gray-800'}`}>{format(day, 'd')}</span>
      <span className="text-xs font-semibold text-gray-500 uppercase">{format(day, 'EEE')}</span>
      {children}
    </button>
  );
}

// Small screens: one card per day, listing availability and appointments.
function WeekList({ doctors, days, single, onDay }) {
  return (
    <div className="space-y-3">
      {days.map((day) => {
        const entries = dayEntries(doctors, ymd(day));
        return (
          <div key={ymd(day)} className="bg-white rounded-2xl border border-gray-200 p-3">
            <DayHeader day={day} onClick={() => onDay(day)}>
              <span className="ms-auto text-xs text-gray-400">{format(day, 'MMM d')}</span>
            </DayHeader>
            <div className="mt-2 space-y-2.5">
              {entries.length === 0 && <p className="text-sm text-gray-400 ps-9">{single ? 'Day off' : 'Nothing scheduled'}</p>}
              {entries.map((e) => (
                <div key={e.doc.id} className="ps-9 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!single && <span className="text-sm font-semibold text-gray-900">{e.doc.fullName}</span>}
                    <AvailPill a={e.a} />
                  </div>
                  {e.res.map((r) => <ApptRow key={r.id} r={r} a={e.a} />)}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Wide screens, one doctor: time grid with the availability band behind the appointment cards.
function WeekGrid({ doc, days, onDay }) {
  const info = days.map((day) => {
    const s = ymd(day);
    const a = availability(doc, s);
    return { day, a, res: doc.reservations.filter((r) => r.date === s) };
  });
  const mins = info.flatMap(({ a, res }) => [
    ...(a.start ? [toMin(a.start), toMin(a.end)] : []),
    ...res.filter((r) => r.time !== '00:00').flatMap((r) => [toMin(r.time), toMin(r.time) + SLOT_MIN]),
  ]);
  const start = Math.min(8 * 60, ...mins.map((m) => Math.floor(m / 60) * 60));
  const end = Math.max(18 * 60, ...mins.map((m) => Math.ceil(m / 60) * 60));
  const y = (m) => (m - start) * PX_PER_MIN;
  const height = y(end);
  const lines = Array.from({ length: (end - start) / SLOT_MIN + 1 }, (_, i) => start + i * SLOT_MIN);
  const lineCls = (m) => (m % 60 === 0 ? 'border-gray-300' : m % 30 === 0 ? 'border-gray-200' : 'border-gray-100');

  return (
    <div className="overflow-auto max-h-[72vh] bg-white rounded-2xl border border-gray-200 shadow-sm">
      <div className="grid min-w-[840px]" style={{ gridTemplateColumns: '60px repeat(7, minmax(110px, 1fr))' }}>
        <div className="sticky top-0 start-0 z-30 bg-white border-b border-gray-300" />
        {info.map(({ day, a, res }) => {
          const anyTime = res.filter((r) => r.time === '00:00').length;
          return (
            <div key={ymd(day)} className="sticky top-0 z-20 bg-white border-b border-s border-gray-300 px-2 py-2">
              <DayHeader day={day} onClick={() => onDay(day)} />
              <p className={`mt-1 text-[11px] font-semibold truncate ${!a.available ? 'text-amber-700' : a.exception ? 'text-violet-700' : a.unrestricted ? 'text-gray-400' : 'text-teal-700'}`}>
                {!a.available ? `Off${a.exception?.reason ? ` · ${a.exception.reason}` : ''}` : a.unrestricted ? 'Open' : `${a.start}–${a.end}`}
              </p>
              {anyTime > 0 && <p className="text-[11px] text-indigo-700 font-semibold">{anyTime} any-time booking{anyTime > 1 ? 's' : ''}</p>}
            </div>
          );
        })}

        <div className="sticky start-0 z-10 bg-white relative" style={{ height }}>
          {lines.filter((m) => m % 30 === 0).map((m) => (
            <span key={m} className={`absolute end-2 whitespace-nowrap ${m % 60 === 0 ? 'text-xs font-semibold text-gray-700' : 'text-[11px] text-gray-400'} ${m === start ? 'translate-y-1' : '-translate-y-1/2'}`} style={{ top: y(m) }}>{h12(m)}</span>
          ))}
        </div>

        {info.map(({ day, a, res }) => (
          <div key={ymd(day)} className={`relative border-s border-gray-300 ${a.available && !a.unrestricted ? 'bg-gray-100/70' : !a.available ? 'bg-amber-50' : 'bg-white'}`} style={{ height }}>
            {/* availability band */}
            {a.available && a.start && (
              <div className={`absolute inset-x-0 border-y ${a.exception ? 'bg-violet-50 border-violet-300' : 'bg-teal-50 border-teal-300'}`}
                style={{ top: y(toMin(a.start)), height: (toMin(a.end) - toMin(a.start)) * PX_PER_MIN }} />
            )}
            {!a.available && (
              <p className="absolute inset-x-0 top-3 text-center text-xs font-semibold text-amber-700">{T("Unavailable")}</p>
            )}
            {lines.map((m) => m !== start && m !== end && <div key={m} className={`absolute inset-x-0 border-t ${lineCls(m)}`} style={{ top: y(m) }} />)}
            {res.filter((r) => r.time !== '00:00').map((r) => {
              const bad = isConflict(r, a);
              return (
                <div key={r.id} title={`${r.time} · ${r.patientName || 'Booked'}${r.reference ? ` (${r.reference})` : ''} · ${r.status}`}
                  className={`absolute start-1 end-1 z-[5] rounded-md px-1.5 text-xs text-white shadow-sm overflow-hidden ${bad ? 'bg-red-600' : 'bg-indigo-600'}`}
                  style={{ top: y(toMin(r.time)) + 1, height: SLOT_MIN * PX_PER_MIN - 2 }}>
                  <span className="font-bold">{r.time}</span> <span className="truncate">{r.patientName || 'Booked'}</span>{bad && ' ⚠'}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Schedule editor modal ─────────────────────────────────────────────────
function ScheduleEditor({ doctor, onClose, onSaved }) {
  const [weekly, setWeekly] = useState(() =>
    Object.fromEntries(WEEK_ORDER.map((d) => {
      const w = doctor.weekly.find((s) => s.dayOfWeek === d);
      return [d, { on: !!w, startTime: w?.startTime || '08:00', endTime: w?.endTime || '14:00' }];
    })));
  const [exceptions, setExceptions] = useState([]);
  const [ex, setEx] = useState({ date: ymd(new Date()), isAvailable: false, startTime: '08:00', endTime: '12:00', reason: '' });
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadExceptions = useCallback(() => {
    apiClient.get('/schedules', { params: { doctorId: doctor.id, from: ymd(new Date()), to: ymd(addDays(new Date(), 365)) } })
      .then((r) => setExceptions(r.data.data?.[0]?.exceptions || []))
      .catch(() => {});
  }, [doctor.id]);
  useEffect(loadExceptions, [loadExceptions]);

  async function run(request, okText) {
    setSaving(true); setMsg(null);
    try {
      const { data } = await request();
      const c = data.conflicts || [];
      setMsg(c.length
        ? { type: 'warn', text: `${okText} ${c.length} existing reservation(s) now fall outside availability and were kept unchanged — please contact the patient(s): ${c.map((r) => r.reference).join(', ')}` }
        : { type: 'ok', text: okText });
      loadExceptions(); onSaved();
    } catch (err) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Request failed.' });
    } finally { setSaving(false); }
  }

  const saveWeekly = () => run(() => apiClient.put(`/schedules/${doctor.id}`, {
    weekly: WEEK_ORDER.filter((d) => weekly[d].on).map((d) => ({ dayOfWeek: d, startTime: weekly[d].startTime, endTime: weekly[d].endTime })),
  }), 'Weekly schedule saved.');
  const addException = () => run(() => apiClient.post(`/schedules/${doctor.id}/exceptions`, ex), 'Exception saved.');
  const removeException = (date) => run(() => apiClient.delete(`/schedules/${doctor.id}/exceptions/${date}`), 'Exception removed.');
  const setDay = (d, patch) => setWeekly((w) => ({ ...w, [d]: { ...w[d], ...patch } }));

  return (
    <Modal title={`Schedule · ${doctor.fullName}`} onClose={onClose}>
      {msg && (
        <div className={`mb-3 p-3 rounded-xl text-sm ${msg.type === 'ok' ? 'bg-teal-50 text-teal-700' : msg.type === 'warn' ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-600'}`}>
          {msg.text}
        </div>
      )}
      <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2">{T("Working days & hours")}</h3>
      <div className="space-y-2 mb-3">
        {WEEK_ORDER.map((d) => (
          <div key={d} className="flex items-center gap-2 text-sm">
            <label className="flex items-center gap-2 w-20">
              <input type="checkbox" checked={weekly[d].on} onChange={(e) => setDay(d, { on: e.target.checked })} />
              {T(DAY_NAMES[d])}
            </label>
            <input type="time" disabled={!weekly[d].on} value={weekly[d].startTime} onChange={(e) => setDay(d, { startTime: e.target.value })} className={`${inputCls} disabled:opacity-40`} />
            <span className="text-gray-400">–</span>
            <input type="time" disabled={!weekly[d].on} value={weekly[d].endTime} onChange={(e) => setDay(d, { endTime: e.target.value })} className={`${inputCls} disabled:opacity-40`} />
          </div>
        ))}
      </div>
      <button disabled={saving} onClick={saveWeekly} className="w-full mb-5 px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-xl hover:bg-teal-700 disabled:opacity-50">
        {T("Save weekly schedule")}
      </button>

      <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2">{T("Exceptions (unavailable days / custom hours)")}</h3>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <input type="date" value={ex.date} min={ymd(new Date())} onChange={(e) => setEx({ ...ex, date: e.target.value })} className={inputCls} />
        <select value={ex.isAvailable ? '1' : '0'} onChange={(e) => setEx({ ...ex, isAvailable: e.target.value === '1' })} className={inputCls}>
          <option value="0">{T("Unavailable")}</option>
          <option value="1">{T("Custom hours")}</option>
        </select>
        {ex.isAvailable && <>
          <input type="time" value={ex.startTime} onChange={(e) => setEx({ ...ex, startTime: e.target.value })} className={inputCls} />
          <input type="time" value={ex.endTime} onChange={(e) => setEx({ ...ex, endTime: e.target.value })} className={inputCls} />
        </>}
        <input placeholder={T("Reason (optional)")} value={ex.reason} onChange={(e) => setEx({ ...ex, reason: e.target.value })} className={`${inputCls} col-span-2`} />
      </div>
      <button disabled={saving} onClick={addException} className="w-full mb-3 px-4 py-2 border border-teal-600 text-teal-700 text-sm font-semibold rounded-xl hover:bg-teal-50 disabled:opacity-50">
        {T("Add exception")}
      </button>
      <ul className="divide-y divide-gray-100 text-sm">
        {exceptions.length === 0 && <li className="py-2 text-gray-400">{T("No upcoming exceptions.")}</li>}
        {exceptions.map((e) => (
          <li key={e.date} className="py-2 flex items-center justify-between gap-2">
            <span>
              <b>{e.date}</b> · {e.isAvailable ? `${e.startTime}–${e.endTime}` : 'Unavailable'}
              {e.reason && <span className="text-gray-500"> · {e.reason}</span>}
            </span>
            <button disabled={saving} onClick={() => removeException(e.date)} className="text-red-600 hover:underline text-xs">{T("Remove")}</button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────
export default function AdminCalendarPage() {
  const { user } = useAuth();
  const isDoctor = user?.role === 'DOCTOR';
  const [showAll, setShowAll] = useState(false); // doctors: false = own schedule only
  const mineOnly = isDoctor && !showAll;
  const [view, setView] = useState('week');
  const [cursor, setCursor] = useState(new Date());
  const [filters, setFilters] = useState({ departmentId: '', specialty: '', doctorId: '' });
  const [options, setOptions] = useState({ departments: [], doctors: [] });
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);

  const [from, to] = view === 'month'
    ? [startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }), endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 })]
    : view === 'week'
      ? [startOfWeek(cursor, { weekStartsOn: 1 }), endOfWeek(cursor, { weekStartsOn: 1 })]
      : [cursor, cursor];
  const fromStr = ymd(from), toStr = ymd(to);

  useEffect(() => {
    Promise.all([apiClient.get('/departments'), apiClient.get('/doctors')])
      .then(([d, doc]) => setOptions({ departments: d.data.data || [], doctors: doc.data.data || [] }))
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    const own = mineOnly && user?.Doctor?.id; // /auth/me includes the doctor id; the userId match below covers a fresh login
    apiClient.get('/schedules', { params: { ...filters, ...(own && { doctorId: own }), from: fromStr, to: toStr } })
      .then((r) => { setDoctors(r.data.data || []); setError(''); })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load schedules.'))
      .finally(() => setLoading(false));
  }, [filters, fromStr, toStr, mineOnly, user?.Doctor?.id]);
  useEffect(load, [load]);

  const shown = mineOnly ? doctors.filter((d) => d.userId === user.id) : doctors;
  const single = shown.length === 1;

  const step = (n) => setCursor((c) => (view === 'month' ? addMonths(c, n) : view === 'week' ? addWeeks(c, n) : addDays(c, n)));
  const specialties = [...new Set(options.doctors.map((d) => d.specialty).filter(Boolean))].sort();
  const doctorOptions = options.doctors.filter((d) =>
    (!filters.departmentId || d.departmentId === filters.departmentId) && (!filters.specialty || d.specialty === filters.specialty));
  const days = eachDayOfInterval({ start: from, end: to });
  const title = view === 'month' ? format(cursor, 'MMMM yyyy')
    : view === 'week' ? `${format(from, 'MMM d')} – ${format(to, 'MMM d, yyyy')}` : format(cursor, 'EEEE, MMM d, yyyy');

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{mineOnly ? 'My Calendar' : 'Doctor Calendar'}</h1>
          <p className="text-sm text-gray-500 mt-1">{mineOnly ? 'Your working hours, days off and appointments' : 'Working hours, unavailable days and bookings'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mineOnly && single && shown[0].canEdit && (
            <button onClick={() => setEditing(shown[0])} className="px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-xl hover:bg-teal-700">{T("Edit my schedule")}</button>
          )}
          {isDoctor && (
            <button onClick={() => { setShowAll((v) => !v); setFilters({ departmentId: '', specialty: '', doctorId: '' }); }}
              className="px-4 py-2 bg-white border border-gray-200 text-sm font-medium text-gray-700 rounded-xl hover:bg-gray-50">
              {mineOnly ? 'Show all doctors' : 'Show only my schedule'}
            </button>
          )}
          <div className="flex rounded-xl border border-gray-200 overflow-hidden text-sm">
            {['month', 'week', 'day'].map((v) => (
              <button key={v} onClick={() => setView(v)}
                className={`px-4 py-2 capitalize ${view === v ? 'bg-teal-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>{v}</button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters + date navigation */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {!mineOnly && <>
          <select aria-label={T("Department")} value={filters.departmentId} className={`${inputCls} min-w-0 flex-1 sm:flex-none`}
            onChange={(e) => setFilters({ ...filters, departmentId: e.target.value, doctorId: '' })}>
            <option value="">{T("All departments")}</option>
            {options.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select aria-label={T("Specialty")} value={filters.specialty} className={`${inputCls} min-w-0 flex-1 sm:flex-none`}
            onChange={(e) => setFilters({ ...filters, specialty: e.target.value, doctorId: '' })}>
            <option value="">{T("All specialties")}</option>
            {specialties.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label={T("Doctor")} value={filters.doctorId} className={`${inputCls} min-w-0 flex-1 sm:flex-none`}
            onChange={(e) => setFilters({ ...filters, doctorId: e.target.value })}>
            <option value="">{T("All doctors")}</option>
            {doctorOptions.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
          </select>
        </>}
        <div className="flex items-center gap-2 sm:ms-auto w-full sm:w-auto">
          <button onClick={() => step(-1)} className="px-3 py-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50" aria-label={T("Previous")}>‹</button>
          <button onClick={() => setCursor(new Date())} className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm hover:bg-gray-50">{T("Today")}</button>
          <button onClick={() => step(1)} className="px-3 py-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50" aria-label={T("Next")}>›</button>
          <span className="text-sm font-semibold text-gray-800 sm:min-w-40">{title}</span>
        </div>
      </div>

      {error && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-xl text-sm">{error}</div>}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 mb-3">
        <span><span className="inline-block w-3 h-3 rounded bg-teal-100 border border-teal-300 align-middle" /> {T("Working hours")}</span>
        <span><span className="inline-block w-3 h-3 rounded bg-violet-100 border border-violet-300 align-middle" /> {T("Custom hours")}</span>
        <span><span className="inline-block w-3 h-3 rounded bg-amber-100 border border-amber-300 align-middle" /> {T("Unavailable")}</span>
        <span><span className="inline-block w-3 h-3 rounded bg-indigo-600 align-middle" /> {T("Appointment")}</span>
        <span><span className="inline-block w-3 h-3 rounded bg-red-600 align-middle" /> {T("⚠ Outside availability")}</span>
      </div>

      {loading ? <div className="text-gray-400 text-center py-16">{T("Loading…")}</div> : view === 'day' ? (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm divide-y divide-gray-100">
          {shown.length === 0 && <p className="p-6 text-center text-gray-400">{mineOnly ? 'No doctor profile is linked to your account.' : 'No doctors match these filters.'}</p>}
          {shown.map((doc) => {
            const a = availability(doc, fromStr);
            const res = doc.reservations.filter((r) => r.date === fromStr);
            return (
              <div key={doc.id} className="p-4 flex flex-wrap gap-x-4 gap-y-2 items-start">
                <div className="w-full sm:w-56">
                  <p className="font-semibold text-gray-900">{doc.fullName}</p>
                  <p className="text-xs text-gray-500">{doc.departmentName} · {doc.specialty}</p>
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <AvailPill a={a} />
                  {res.length === 0 && <p className="text-xs text-gray-400">{T("No appointments")}</p>}
                  {res.map((r) => <ApptRow key={r.id} r={r} a={a} />)}
                </div>
                {doc.canEdit && !mineOnly && <button onClick={() => setEditing(doc)} className="text-teal-600 text-sm font-semibold hover:underline">{T("Edit schedule")}</button>}
              </div>
            );
          })}
        </div>
      ) : view === 'week' ? (
        <>
          {shown.length === 0 && <p className="bg-white rounded-2xl border border-gray-200 p-6 text-center text-gray-400">{mineOnly ? 'No doctor profile is linked to your account.' : 'No doctors match these filters.'}</p>}
          {shown.length > 0 && (
            <>
              <div className="md:hidden"><WeekList doctors={shown} days={days} single={single} onDay={(d) => { setCursor(d); setView('day'); }} /></div>
              <div className="hidden md:block">
                {single
                  ? <WeekGrid doc={shown[0]} days={days} onDay={(d) => { setCursor(d); setView('day'); }} />
                  : (
                    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
                      <div className="grid grid-cols-7 min-w-[700px]">
                        {WEEK_ORDER.map((d) => <div key={d} className="px-2 py-2 text-xs font-semibold text-gray-500 uppercase bg-gray-50">{T(DAY_NAMES[d])}</div>)}
                        {days.map((day) => {
                          const entries = dayEntries(shown, ymd(day));
                          return (
                            <button key={ymd(day)} onClick={() => { setCursor(day); setView('day'); }}
                              className="text-start align-top border-t border-s border-gray-200 p-1.5 space-y-1 hover:bg-gray-50 min-h-48">
                              <div className={`text-xs font-semibold ${isToday(day) ? 'text-white bg-teal-600 rounded-full w-6 h-6 flex items-center justify-center' : 'text-gray-700'}`}>{format(day, 'd')}</div>
                              {entries.map((e) => <EntryChip key={e.doc.id} e={e} />)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>
            </>
          )}
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
          <div className="grid grid-cols-7 min-w-[700px]">
            {WEEK_ORDER.map((d) => <div key={d} className="px-2 py-2 text-xs font-semibold text-gray-500 uppercase bg-gray-50">{T(DAY_NAMES[d])}</div>)}
            {days.map((day) => {
              const entries = dayEntries(shown, ymd(day));
              return (
                <button key={ymd(day)} onClick={() => { setCursor(day); setView('day'); }}
                  className={`text-start align-top border-t border-s border-gray-200 p-1.5 space-y-1 hover:bg-gray-50 min-h-24 ${!isSameMonth(day, cursor) ? 'opacity-40' : ''}`}>
                  <div className={`text-xs font-semibold ${isToday(day) ? 'text-white bg-teal-600 rounded-full w-6 h-6 flex items-center justify-center' : 'text-gray-700'}`}>{format(day, 'd')}</div>
                  {entries.slice(0, 3).map((e) => <EntryChip key={e.doc.id} e={e} compact />)}
                  {entries.length > 3 && <div className="text-xs text-gray-400">+{entries.length - 3} more</div>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Weekly summary with edit access */}
      {!loading && view !== 'day' && shown.length > 0 && (
        <div className="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>{['Doctor', 'Department', 'Weekly hours', ''].map((h) => <th key={h} className="text-start px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T(h)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {shown.map((doc) => (
                <tr key={doc.id}>
                  <td className="px-5 py-3 font-medium text-gray-900">{doc.fullName}</td>
                  <td className="px-5 py-3 text-gray-500">{doc.departmentName}</td>
                  <td className="px-5 py-3 text-gray-600">
                    {doc.weekly.length ? doc.weekly.map((w) => `${T(DAY_NAMES[w.dayOfWeek])} ${w.startTime}–${w.endTime}`).join(', ') : <span className="text-gray-400">{T("No schedule set (bookable any day)")}</span>}
                  </td>
                  <td className="px-5 py-3 text-end">
                    {doc.canEdit && <button onClick={() => setEditing(doc)} className="text-teal-600 font-semibold hover:underline">{T("Edit")}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && <ScheduleEditor doctor={editing} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  );
}
