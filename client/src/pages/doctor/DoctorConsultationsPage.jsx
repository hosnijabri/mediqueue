/**
 * Doctor consultations — today's queue with one-tap actions, secure consultation notes, note sharing,
 * note-access audit and the doctor's own patient feedback.
 * Route: /doctor/consultations (DOCTOR only — admins cannot read notes; the API enforces it too).
 *
 * Layout: queue (in progress → waiting → finished) beside the selected patient's notes. On phones the
 * two are one screen at a time: tap a patient to open the notes, "Back to queue" to return.
 */

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../config/apiClient';
import { useSocket } from '../../context/SocketContext';
import PriorityControl from '../../components/common/PriorityControl';
import Prescription from '../../components/doctor/Prescription';

const apiErr = (ex, fallback) => ex.response?.data?.message || fallback;

// Same colours as Daily Operations so a status looks the same everywhere.
const STATUS = {
  WAITING:         { bar: 'border-s-amber-400',  badge: 'bg-amber-100 text-amber-800',   label: 'Waiting' },
  CALLED:          { bar: 'border-s-violet-500', badge: 'bg-violet-100 text-violet-800', label: 'Called' },
  IN_CONSULTATION: { bar: 'border-s-teal-500',   badge: 'bg-teal-100 text-teal-800',     label: 'In consultation' },
  COMPLETED:       { bar: 'border-s-green-500',  badge: 'bg-green-100 text-green-800',   label: 'Completed' },
  CANCELLED:       { bar: 'border-s-red-400',    badge: 'bg-red-100 text-red-700',       label: 'Cancelled' },
};
const ACTIONS = {
  WAITING:         [['IN_CONSULTATION', 'start', 'Start consult', 'primary'], ['CALLED', 'call', 'Call', 'soft'], ['CANCELLED', 'cancel', 'Cancel', 'danger']],
  CALLED:          [['IN_CONSULTATION', 'start', 'Start consult', 'primary'], ['WAITING', 'back', 'Back to waiting', 'soft'], ['CANCELLED', 'cancel', 'Cancel', 'danger']],
  IN_CONSULTATION: [['COMPLETED', 'done', 'Mark done', 'success'], ['WAITING', 'back', 'Back to waiting', 'soft']],
};
const BTN = {
  primary: 'bg-teal-600 text-white hover:bg-teal-700',
  success: 'bg-green-600 text-white hover:bg-green-700',
  soft:    'bg-gray-100 text-gray-700 hover:bg-gray-200',
  danger:  'bg-red-50 text-red-700 hover:bg-red-100',
};

function StatusBadge({ status }) {
  const { t } = useTranslation();
  const s = STATUS[status];
  return <span className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full ${s.badge}`}>{t(`doctor.status.${status}`, s.label)}</span>;
}

function Actions({ q, busy, onSet }) {
  const { t } = useTranslation();
  const list = ACTIONS[q.status];
  if (!list) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {list.map(([to, key, label, kind]) => (
        <button key={key} disabled={busy} onClick={() => onSet(q, to)}
          className={`min-h-[40px] px-3.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 ${BTN[kind]}`}>
          {t(`doctor.${key}`, label)}
        </button>
      ))}
    </div>
  );
}

function QueueCard({ q, selected, busy, next, onSelect, onSet, onChanged }) {
  const { t } = useTranslation();
  const s = STATUS[q.status];
  return (
    <div data-selected={selected} className={`qcard rounded-2xl border border-s-4 bg-white p-3.5 shadow-sm ${s.bar} border-gray-200`} onClick={() => onSelect(q.id)}>
      <button onClick={() => onSelect(q.id)} aria-pressed={selected} className="flex w-full items-center gap-3 text-start">
        <span className="grid h-12 min-w-[3rem] place-items-center rounded-xl bg-teal-50 px-2 text-xl font-extrabold text-teal-700">#{q.ticketNumber}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-gray-900">{q.Patient?.fullName}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={q.status} />
            {next && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-gray-900 text-white">{t('doctor.upNext', 'Up next')}</span>}
            {q.priority === 'URGENT' && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">{t('priority.urgent', 'Urgent')}</span>}
          </span>
        </span>
        <span className="qopen text-lg font-bold rtl:rotate-180" aria-hidden>{selected ? '●' : '›'}</span>
      </button>
      <div className="mt-3" onClick={(e) => e.stopPropagation()}><Actions q={q} busy={busy} onSet={onSet} /></div>
      <PriorityControl ticket={{ ...q, urgent: q.priority === 'URGENT' }} onChanged={onChanged} />
    </div>
  );
}

function Notes({ ticket, busy, onSet, onBack, onChanged }) {
  const { t } = useTranslation();
  const pid = ticket.patientId;
  const [notes, setNotes] = useState([]);
  const [grants, setGrants] = useState([]);
  const [colleagues, setColleagues] = useState([]);
  const [audit, setAudit] = useState(null);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(null); // { id, body }
  const [share, setShare] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [n, g] = await Promise.all([api.get(`/api/clinical/doctor/patients/${pid}/notes`), api.get(`/api/clinical/doctor/patients/${pid}/grants`)]);
      setNotes(n.data.data); setGrants(g.data.data);
    } catch (ex) { setErr(apiErr(ex, t('notes.loadFailed', 'Could not load notes.'))); }
  }, [pid, t]);

  useEffect(() => { setAudit(null); setEditing(null); setText(''); load(); }, [load]);
  useEffect(() => { api.get('/api/clinical/doctor/colleagues').then((r) => setColleagues(r.data.data)).catch(() => {}); }, []);

  async function run(request) {
    setErr('');
    try { await request(); await load(); return true; }
    catch (ex) { setErr(apiErr(ex, t('notes.saveFailed', 'Could not save.'))); return false; }
  }
  const add = async (e) => {
    e.preventDefault();
    if (text.trim() && await run(() => api.post(`/api/clinical/doctor/consultations/${ticket.Consultation.id}/notes`, { body: text }))) setText('');
  };
  const saveEdit = async () => { if (editing.body.trim() && await run(() => api.patch(`/api/clinical/doctor/notes/${editing.id}`, { body: editing.body }))) setEditing(null); };
  const showAudit = async () => {
    if (audit) return setAudit(null);
    try { setAudit((await api.get(`/api/clinical/doctor/patients/${pid}/audit`)).data.data); }
    catch (ex) { setErr(apiErr(ex, t('notes.loadFailed', 'Could not load notes.'))); }
  };
  const box = 'w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-teal-500 outline-none bg-white';

  return (
    <div className="space-y-4">
      {/* Patient context: who, where they are in the queue, and the same one-tap actions as the list */}
      <div>
        <button onClick={onBack} className="lg:hidden mb-3 inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-teal-700">
          <span className="rtl:rotate-180" aria-hidden>‹</span> {t('doctor.backToQueue', 'Back to queue')}
        </button>
        <div className="flex items-center gap-3">
          <span className="grid h-14 min-w-[3.5rem] place-items-center rounded-2xl bg-teal-600 px-2 text-2xl font-extrabold text-white">#{ticket.ticketNumber}</span>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-gray-900">{ticket.Patient?.fullName}</h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <StatusBadge status={ticket.status} />
              {ticket.priority === 'URGENT' && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">{t('priority.urgent', 'Urgent')}</span>}
            </div>
          </div>
        </div>
        {ACTIONS[ticket.status] && <div className="mt-3"><Actions q={ticket} busy={busy} onSet={onSet} /></div>}
        {ticket.priority === 'URGENT' && ticket.priorityReason && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{t('priority.reason', 'Reason')}: {ticket.priorityReason}</p>}
      </div>

      {err && <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-xl p-2.5">{err}</p>}

      <section className="space-y-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-gray-500">{t('notes.title', 'Notes')}</h3>
        {ticket.Consultation ? (
          <form onSubmit={add} className="space-y-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={5000} className={box} placeholder={t('notes.placeholder', 'Write a consultation note…')} />
            <button disabled={!text.trim()} className="min-h-[40px] px-4 bg-teal-600 text-white rounded-xl text-sm font-semibold hover:bg-teal-700 disabled:opacity-50">{t('notes.add', 'Add note')}</button>
          </form>
        ) : (
          <p className="rounded-xl border border-dashed border-gray-300 bg-white px-3 py-3 text-sm text-gray-500">{t('notes.startFirst', 'Notes can be added once the consultation has started.')}</p>
        )}

        <ul className="space-y-2">
          {notes.length === 0 && <li className="text-sm text-gray-500">{t('notes.none', 'No notes for this patient yet.')}</li>}
          {notes.map((n) => (
            <li key={n.id} className="border border-gray-200 rounded-xl p-3 bg-white">
              <p className="text-xs text-gray-500 mb-1">{new Date(n.createdAt).toLocaleString()} · {n.mine ? t('notes.you', 'You') : n.authorName}
                {new Date(n.updatedAt) - new Date(n.createdAt) > 1000 && ` · ${t('notes.edited', 'edited')} ${new Date(n.updatedAt).toLocaleString()}`}</p>
              {editing?.id === n.id ? (
                <>
                  <textarea value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} rows={3} maxLength={5000} className={box} />
                  <div className="flex gap-4 mt-2 text-sm">
                    <button onClick={saveEdit} className="font-semibold text-teal-700">{t('common.save', 'Save')}</button>
                    <button onClick={() => setEditing(null)} className="text-gray-500">{t('common.cancel', 'Cancel')}</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">{n.body}</p>
                  {n.mine && (
                    <div className="flex gap-4 mt-2 text-sm">
                      <button onClick={() => setEditing({ id: n.id, body: n.body })} className="text-teal-700 font-medium">{t('common.edit', 'Edit')}</button>
                      <button onClick={() => window.confirm(t('notes.confirmDelete', 'Delete this note?')) && run(() => api.delete(`/api/clinical/doctor/notes/${n.id}`))} className="text-red-600 font-medium">{t('common.delete', 'Delete')}</button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <Prescription ticket={ticket} />

      {/* Rarely needed during a busy day: collapsed by default */}
      <details className="rounded-xl border border-gray-200 bg-white p-3">
        <summary className="cursor-pointer text-sm font-semibold text-gray-700">{t('doctor.sharing', 'Sharing & access history')}</summary>
        <div className="mt-3 space-y-3">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-gray-700">{t('notes.sharedWith', 'Shared with')}</p>
            {grants.length === 0 && <p className="text-xs text-gray-500">{t('notes.sharedNobody', 'Nobody — only you can read your notes.')}</p>}
            {grants.map((g) => (
              <div key={g.id} className="flex items-center justify-between text-sm">
                <span>{g.doctorName}</span>
                <button onClick={() => run(() => api.delete(`/api/clinical/doctor/grants/${g.id}`))} className="text-xs font-medium text-red-600">{t('notes.revoke', 'Revoke')}</button>
              </div>
            ))}
            <div className="flex gap-2">
              <select value={share} onChange={(e) => setShare(e.target.value)} className={box}>
                <option value="">{t('notes.pickDoctor', 'Share with a doctor…')}</option>
                {colleagues.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
              </select>
              <button disabled={!share} onClick={async () => { if (await run(() => api.post(`/api/clinical/doctor/patients/${pid}/grants`, { doctorUserId: share }))) setShare(''); }}
                className="px-3.5 bg-gray-900 text-white rounded-xl text-sm disabled:opacity-40">{t('notes.share', 'Share')}</button>
            </div>
          </div>
          <div>
            <button onClick={showAudit} className="text-xs font-medium text-gray-600 hover:underline">{t('notes.audit', 'Access history')}</button>
            {audit && (
              <ul className="mt-1 text-xs text-gray-600 space-y-0.5">
                {audit.length === 0 && <li>{t('notes.noAudit', 'No activity yet.')}</li>}
                {audit.map((a) => <li key={a.id}>{new Date(a.createdAt).toLocaleString()} · {a.action} · {a.actorName}</li>)}
              </ul>
            )}
          </div>
          <PriorityControl ticket={{ ...ticket, urgent: ticket.priority === 'URGENT' }} onChanged={onChanged} />
        </div>
      </details>
    </div>
  );
}

function FeedbackSummary() {
  const { t } = useTranslation();
  const [fb, setFb] = useState(null);
  useEffect(() => { api.get('/api/clinical/feedback').then((r) => setFb(r.data.data)).catch(() => {}); }, []);
  if (!fb) return null;
  return (
    <section className="mt-6 bg-white border border-gray-200 rounded-2xl p-4">
      <h2 className="font-bold text-gray-900 mb-2">{t('feedback.title', 'Patient feedback')}</h2>
      {fb.count === 0 ? <p className="text-sm text-gray-500">{t('feedback.none', 'No feedback yet.')}</p> : (
        <>
          <p className="text-sm text-gray-700 mb-2">{t('feedback.consultation', 'Consultation')}: <b>{fb.avgConsultation}</b>/5 · {t('feedback.waiting', 'Waiting')}: <b>{fb.avgWaiting}</b>/5 · {fb.count}</p>
          <ul className="space-y-1 text-sm text-gray-600">
            {fb.items.filter((i) => i.comment).slice(0, 5).map((i) => <li key={i.id}>“{i.comment}” — {i.consultationRating}/5</li>)}
          </ul>
        </>
      )}
    </section>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className={`rounded-2xl border px-3 py-2.5 ${tone}`}>
      <p className="text-2xl font-extrabold leading-none">{value}</p>
      <p className="mt-1 text-xs font-medium opacity-80">{label}</p>
    </div>
  );
}

export default function DoctorConsultationsPage() {
  const { t, i18n } = useTranslation();
  const { socket } = useSocket();
  const [queue, setQueue] = useState(null);
  const [selId, setSelId] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [showFinished, setShowFinished] = useState(false);

  const load = useCallback(() => {
    api.get('/api/clinical/doctor/queue').then((r) => setQueue(r.data.data)).catch((ex) => setError(apiErr(ex, t('notes.loadFailed', 'Could not load notes.'))));
  }, [t]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!socket) return;
    socket.on('queue_updated', load);
    return () => socket.off('queue_updated', load);
  }, [socket, load]);

  async function setStatus(q, status) {
    if (status === 'CANCELLED' && !window.confirm(t('doctor.confirmCancel', 'Cancel this ticket?'))) return;
    setBusyId(q.id); setError('');
    try { await api.patch(`/api/clinical/doctor/tickets/${q.id}/status`, { status }); load(); }
    catch (ex) { setError(apiErr(ex, t('doctor.actionFailed', 'Action failed.'))); }
    finally { setBusyId(null); }
  }

  const all = queue || [];
  const inProgress = all.filter((q) => q.status === 'IN_CONSULTATION' || q.status === 'CALLED');
  const waiting = all.filter((q) => q.status === 'WAITING');
  const finished = all.filter((q) => q.status === 'COMPLETED' || q.status === 'CANCELLED');
  const sel = all.find((q) => q.id === selId);
  const card = (q, next) => <QueueCard key={q.id} q={q} selected={q.id === selId} busy={busyId === q.id} next={next} onSelect={setSelId} onSet={setStatus} onChanged={load} />;
  const dot = (c) => ({ '--dot': c });

  return (
    <div className="max-w-6xl mx-auto p-4 lg:p-6">
      <div className={`mb-4 ${sel ? 'hidden lg:block' : ''}`}>
        <h1 className="text-2xl font-extrabold text-gray-900">{t('doctor.consultations', 'My consultations')}</h1>
        <p className="text-sm text-gray-500">{new Date().toLocaleDateString(i18n.language, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Stat label={t('doctor.status.WAITING', 'Waiting')} value={waiting.length} tone="border-amber-200 bg-amber-50 text-amber-900" />
          <Stat label={t('doctor.inProgress', 'In progress')} value={inProgress.length} tone="border-teal-200 bg-teal-50 text-teal-900" />
          <Stat label={t('doctor.status.COMPLETED', 'Completed')} value={all.filter((q) => q.status === 'COMPLETED').length} tone="border-green-200 bg-green-50 text-green-900" />
          <Stat label={t('doctor.status.CANCELLED', 'Cancelled')} value={all.filter((q) => q.status === 'CANCELLED').length} tone="border-gray-200 bg-white text-gray-800" />
        </div>
      </div>

      {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className={`space-y-5 ${sel ? 'hidden lg:block' : ''}`}>
          {queue === null && <p className="text-sm text-gray-500">{t('common.loading', 'Loading…')}</p>}
          {queue?.length === 0 && <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-500">{t('doctor.emptyQueue', 'No patients in your queue today.')}</p>}

          {inProgress.length > 0 && (
            <section>
              <h2 className="qhead mb-2" style={dot('var(--cp-primary)')}><span className="qdot" aria-hidden />{t('doctor.inProgress', 'In progress')}<span className="qcount">{inProgress.length}</span></h2>
              <div className="space-y-2.5">{inProgress.map((q) => card(q, false))}</div>
            </section>
          )}
          {waiting.length > 0 && (
            <section>
              <h2 className="qhead mb-2" style={dot('var(--warn)')}><span className="qdot" aria-hidden />{t('doctor.status.WAITING', 'Waiting')}<span className="qcount">{waiting.length}</span></h2>
              <div className="space-y-2.5">{waiting.map((q, i) => card(q, i === 0 && inProgress.length === 0))}</div>
            </section>
          )}
          {finished.length > 0 && (
            <section>
              <button onClick={() => setShowFinished((v) => !v)} className="qhead mb-2" style={dot('var(--ok)')} aria-expanded={showFinished}>
                <span className="qdot" aria-hidden />{t('doctor.finished', 'Finished')}<span className="qcount">{finished.length}</span>
                <span aria-hidden className="text-[10px]">{showFinished ? '▲' : '▼'}</span>
              </button>
              {showFinished && <div className="space-y-2.5">{finished.map((q) => card(q, false))}</div>}
            </section>
          )}
        </div>

        <div className={`${sel ? '' : 'hidden lg:block'} lg:sticky lg:top-4 lg:self-start`}>
          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            {sel
              ? <Notes ticket={sel} busy={busyId === sel.id} onSet={setStatus} onBack={() => setSelId(null)} onChanged={load} />
              : <p className="py-10 text-center text-sm text-gray-500">{t('doctor.pickPatient', 'Select a patient to view or write notes.')}</p>}
          </div>
        </div>
      </div>

      <FeedbackSummary />
    </div>
  );
}
