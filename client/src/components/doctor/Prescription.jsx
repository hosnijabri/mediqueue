/**
 * Prescription panel for the doctor's consultation screen.
 *  - the doctor picks medications from the clinic list (or types one), sets dosage / frequency / duration,
 *    builds a draft, then saves it in one go; the server checks names against the patient's allergies and recent
 *    prescriptions and asks for confirmation when something matches;
 *  - saved prescriptions for the patient are listed below (printable as PDF) and the author can remove a line;
 *  - "Manage medication list" lets doctors add and remove medications of the shared list.
 * Everything is stored in the database through /api/clinical/doctor/... (treating doctor only).
 */
import { useCallback, useEffect, useState } from 'react';
import { Pill, Plus, X, ListPlus, Trash2, Check, Printer, TriangleAlert, Pencil } from 'lucide-react';
import api from '../../config/apiClient';
import Modal from '../admin/Modal';
import PrescriptionSheet from './PrescriptionSheet';
import { T } from '../../i18n/adminDict';
import i18n from '../../i18n';

const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Drops', 'Inhaler', 'Other'];
const FREQUENCIES = ['Once daily', 'Twice daily', '3 times daily', 'Every 8 hours', 'As needed'];
const DURATIONS = ['3 days', '5 days', '7 days', '10 days', '14 days', '1 month'];
const BASE = '/api/clinical/doctor';
const field = 'w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-teal-500 outline-none';
const label = (m) => [m.name, m.strength, m.form].filter(Boolean).join(' · ');
const errOf = (ex, fallback) => ex?.response?.data?.message || fallback;
const day = (d) => new Date(d).toLocaleDateString(i18n.language?.slice(0, 2) || 'en', { year: 'numeric', month: 'short', day: 'numeric' });

function warningText(w) {
  if (w.type === 'allergy') return T('Possible allergy: {med} matches "{allergy}" in the patient record.', { med: w.medication, allergy: w.allergy });
  if (w.type === 'duplicate') return T('{med} is listed twice in this prescription.', { med: w.medication });
  return T('{med} was already prescribed on {date}.', { med: w.medication, date: day(w.date) });
}

function MedicationList({ onClose, onChanged }) {
  const [meds, setMeds] = useState([]);
  const [form, setForm] = useState({ name: '', form: '', strength: '' });
  const [err, setErr] = useState('');
  const load = useCallback(() => api.get(`${BASE}/medications`).then((r) => setMeds(r.data.data)).catch((ex) => setErr(errOf(ex, T('Could not save.')))), []);
  useEffect(() => { load(); }, [load]);

  const run = async (request) => {
    setErr('');
    try { await request(); await load(); onChanged(); return true; } catch (ex) { setErr(errOf(ex, T('Could not save.'))); return false; }
  };
  const add = async (e) => {
    e.preventDefault();
    if (form.name.trim() && await run(() => api.post(`${BASE}/medications`, form))) setForm({ name: '', form: '', strength: '' });
  };

  return (
    <Modal title={T('Medication list')} onClose={onClose}>
      <form onSubmit={add} className="space-y-2">
        <p className="text-sm font-semibold text-gray-800">{T('Add a medication')}</p>
        <input className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={T('Medication name')} maxLength={120} required />
        <div className="grid grid-cols-2 gap-2">
          <select className={field} value={form.form} onChange={(e) => setForm({ ...form, form: e.target.value })} aria-label={T('Form')}>
            <option value="">{T('Form')}</option>
            {FORMS.map((f) => <option key={f} value={f}>{T(f)}</option>)}
          </select>
          <input className={field} value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })} placeholder={T('e.g. 500 mg')} maxLength={40} aria-label={T('Strength')} />
        </div>
        <button className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-teal-600 text-sm font-semibold"><Plus className="w-4 h-4" aria-hidden="true" />{T('Add')}</button>
      </form>
      {err && <p role="alert" className="mt-3 text-sm text-red-600 bg-red-50 rounded-xl p-2.5">{err}</p>}
      <ul className="mt-4 divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
        {meds.length === 0 && <li className="p-3 text-sm text-gray-500">{T('The list is empty. Add the medications your clinic uses.')}</li>}
        {meds.map((m) => (
          <li key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <span className="flex-1 min-w-0 truncate text-gray-900">{label(m)}</span>
            <button type="button" onClick={() => run(() => api.delete(`${BASE}/medications/${m.id}`))} className="text-red-600 text-xs font-medium inline-flex items-center gap-1" aria-label={`${T('Remove from list')}: ${label(m)}`}>
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />{T('Remove')}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function Allergies({ pid }) {
  const [value, setValue] = useState('');
  const [draft, setDraft] = useState(null); // null = not editing
  const [err, setErr] = useState('');
  useEffect(() => { setDraft(null); api.get(`${BASE}/patients/${pid}/allergies`).then((r) => setValue(r.data.data.allergies)).catch(() => {}); }, [pid]);
  const save = async () => {
    try { const r = await api.put(`${BASE}/patients/${pid}/allergies`, { allergies: draft }); setValue(r.data.data.allergies); setDraft(null); setErr(''); }
    catch (ex) { setErr(errOf(ex, T('Could not save.'))); }
  };
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm">
      {draft === null ? (
        <div className="flex items-start gap-2">
          <p className="flex-1 min-w-0"><b className="text-gray-800">{T('Allergies')}:</b> <span className={value ? 'text-amber-800' : 'text-gray-500'}>{value || T('No allergies recorded')}</span></p>
          <button type="button" onClick={() => setDraft(value)} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"><Pencil className="w-3.5 h-3.5" aria-hidden="true" />{T('Edit')}</button>
        </div>
      ) : (
        <div className="space-y-2">
          <input className={field} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={T('e.g. penicillin, peanuts')} maxLength={500} aria-label={T('Allergies')} autoFocus />
          <p className="text-xs text-gray-500">{T('Separate with commas. The prescription check compares names only.')}</p>
          <div className="flex gap-2">
            <button type="button" onClick={save} className="h-9 px-4 rounded-lg bg-teal-600 text-xs font-semibold">{T('Save')}</button>
            <button type="button" onClick={() => setDraft(null)} className="h-9 px-3 rounded-lg text-xs text-gray-600 hover:bg-gray-100">{T('Cancel')}</button>
          </div>
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-xs text-red-600">{err}</p>}
    </div>
  );
}

export default function Prescription({ ticket }) {
  const pid = ticket.patientId;
  const consultationId = ticket.Consultation?.id;
  const [meds, setMeds] = useState([]);
  const [saved, setSaved] = useState([]);
  const [draft, setDraft] = useState([]);
  const blank = { medicationId: '', medicationName: '', dosage: '', frequency: '', duration: '', instructions: '' };
  const [line, setLine] = useState(blank);
  const [manage, setManage] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [warnings, setWarnings] = useState(null); // set when the server wants a confirmation
  const [sheet, setSheet] = useState(null);

  const loadMeds = useCallback(() => api.get(`${BASE}/medications`).then((r) => setMeds(r.data.data)).catch(() => {}), []);
  const loadSaved = useCallback(() => api.get(`${BASE}/patients/${pid}/prescriptions`).then((r) => setSaved(r.data.data)).catch((ex) => setErr(errOf(ex, T('Could not load prescriptions.')))), [pid]);
  useEffect(() => { setDraft([]); setLine(blank); setOk(false); setErr(''); setWarnings(null); loadSaved(); }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadMeds(); }, [loadMeds]);

  const other = line.medicationId === 'other' || (meds.length === 0);
  const canAdd = other ? line.medicationName.trim() : line.medicationId;
  const addLine = (e) => {
    e.preventDefault();
    if (!canAdd) return;
    const m = meds.find((x) => x.id === line.medicationId);
    setDraft([...draft, { ...line, medicationId: other ? '' : line.medicationId, label: other ? line.medicationName.trim() : label(m) }]);
    setLine({ ...blank, medicationId: line.medicationId === 'other' ? 'other' : '' }); setOk(false); setWarnings(null);
  };
  const save = async (acknowledged = false) => {
    setBusy(true); setErr('');
    try {
      await api.post(`${BASE}/consultations/${consultationId}/prescriptions`, { acknowledged, items: draft.map(({ label: _l, ...d }) => ({ ...d, medicationId: d.medicationId || undefined })) });
      setDraft([]); setWarnings(null); setOk(true); await loadSaved();
    } catch (ex) {
      if (ex?.response?.status === 409 && ex.response.data?.needsConfirmation) setWarnings(ex.response.data.warnings);
      else setErr(errOf(ex, T('Could not save.')));
    } finally { setBusy(false); }
  };
  const removeSaved = async (id) => {
    if (!window.confirm(T('Remove this medication line?'))) return;
    try { await api.delete(`${BASE}/prescriptions/${id}`); await loadSaved(); } catch (ex) { setErr(errOf(ex, T('Could not save.'))); }
  };

  // saved lines grouped per consultation (they arrive newest first)
  const groups = [];
  for (const r of saved) {
    const g = groups.find((x) => x.id === r.consultationId);
    if (g) g.items.push(r); else groups.push({ id: r.consultationId, at: r.createdAt, author: r.mine ? T('You') : r.authorName, authorName: r.authorName, specialty: r.specialty, department: r.department, items: [r] });
  }

  return (
    <section className="space-y-3" aria-labelledby="rx-title">
      <div className="flex items-center justify-between gap-2">
        <h3 id="rx-title" className="text-sm font-bold uppercase tracking-wide text-gray-500 inline-flex items-center gap-1.5"><Pill className="w-4 h-4" aria-hidden="true" />{T('Prescription')}</h3>
        <button type="button" onClick={() => setManage(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"><ListPlus className="w-4 h-4" aria-hidden="true" />{T('Manage medication list')}</button>
      </div>

      {consultationId && <Allergies pid={pid} />}
      {err && <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-xl p-2.5">{err}</p>}
      {ok && <p role="status" className="text-sm text-green-700 bg-green-50 rounded-xl p-2.5 inline-flex items-center gap-1.5 w-full"><Check className="w-4 h-4" aria-hidden="true" />{T('Prescription saved.')}</p>}

      {consultationId ? (
        <form onSubmit={addLine} className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
          {meds.length > 0 ? (
            <select className={field} value={line.medicationId} onChange={(e) => setLine({ ...line, medicationId: e.target.value })} aria-label={T('Medication')}>
              <option value="">{T('Select a medication…')}</option>
              {meds.map((m) => <option key={m.id} value={m.id}>{label(m)}</option>)}
              <option value="other">{T('Other (type a name)')}</option>
            </select>
          ) : <p className="text-xs text-gray-500">{T('The list is empty. Add the medications your clinic uses.')}</p>}
          {other && <input className={field} value={line.medicationName} onChange={(e) => setLine({ ...line, medicationName: e.target.value })} placeholder={T('Medication name')} maxLength={160} aria-label={T('Medication name')} />}
          <div className="grid sm:grid-cols-3 gap-2">
            <input className={field} value={line.dosage} onChange={(e) => setLine({ ...line, dosage: e.target.value })} placeholder={T('Dosage (e.g. 1 tablet)')} maxLength={200} aria-label={T('Dosage')} />
            <input className={field} list="rx-freq" value={line.frequency} onChange={(e) => setLine({ ...line, frequency: e.target.value })} placeholder={T('Frequency')} maxLength={200} aria-label={T('Frequency')} />
            <input className={field} list="rx-dur" value={line.duration} onChange={(e) => setLine({ ...line, duration: e.target.value })} placeholder={T('Duration')} maxLength={200} aria-label={T('Duration')} />
          </div>
          <datalist id="rx-freq">{FREQUENCIES.map((f) => <option key={f} value={T(f)} />)}</datalist>
          <datalist id="rx-dur">{DURATIONS.map((d) => <option key={d} value={T(d)} />)}</datalist>
          <input className={field} value={line.instructions} onChange={(e) => setLine({ ...line, instructions: e.target.value })} placeholder={T('Instructions (optional)')} maxLength={500} aria-label={T('Instructions (optional)')} />
          <button disabled={!canAdd} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-gray-100 text-gray-800 text-sm font-semibold hover:bg-gray-200 disabled:opacity-50">
            <Plus className="w-4 h-4" aria-hidden="true" />{T('Add to prescription')}
          </button>
        </form>
      ) : (
        <p className="rounded-xl border border-dashed border-gray-300 bg-white px-3 py-3 text-sm text-gray-500">{T('Prescriptions can be written once the consultation has started.')}</p>
      )}

      {draft.length > 0 && (
        <div className="border border-teal-200 rounded-xl bg-teal-50 p-3 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-teal-800">{T('To prescribe')} ({draft.length})</p>
          <ul className="space-y-1.5">
            {draft.map((d, i) => (
              <li key={i} className="flex items-start gap-2 text-sm bg-white rounded-lg px-3 py-2 border border-gray-200">
                <span className="flex-1 min-w-0">
                  <span className="block font-medium text-gray-900">{d.label}</span>
                  <span className="block text-xs text-gray-500">{[d.dosage, d.frequency, d.duration, d.instructions].filter(Boolean).join(' · ')}</span>
                </span>
                <button type="button" onClick={() => { setDraft(draft.filter((_, j) => j !== i)); setWarnings(null); }} className="text-gray-400 hover:text-red-600" aria-label={`${T('Remove')}: ${d.label}`}><X className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>

          {warnings && (
            <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-2">
              <p className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-900"><TriangleAlert className="w-4 h-4" aria-hidden="true" />{T('Check before prescribing')}</p>
              <ul className="list-disc ps-5 space-y-1 text-sm text-amber-900">{warnings.map((w, i) => <li key={i}>{warningText(w)}</li>)}</ul>
              <p className="text-xs text-amber-800">{T('This check compares names only; it does not know drug classes or interactions.')}</p>
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => save(true)} className="h-9 px-4 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-50">{T('Prescribe anyway')}</button>
                <button type="button" onClick={() => setWarnings(null)} className="h-9 px-3 rounded-lg text-xs text-amber-900 hover:bg-amber-100">{T('Go back')}</button>
              </div>
            </div>
          )}

          {!warnings && (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => save(false)} className="h-10 px-4 rounded-xl bg-teal-600 text-sm font-semibold disabled:opacity-50">{T('Save prescription')}</button>
              <button type="button" onClick={() => setDraft([])} className="h-10 px-3 rounded-xl text-sm text-gray-600 hover:bg-white">{T('Clear')}</button>
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-gray-500">{T('Saved prescriptions')}</h4>
        {groups.length === 0 && <p className="text-sm text-gray-500">{T('No prescriptions yet.')}</p>}
        {groups.map((g) => (
          <div key={g.id} className="border border-gray-200 rounded-xl p-3 bg-white">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-xs text-gray-500">{new Date(g.at).toLocaleString()} · {g.author}</p>
              <button type="button" onClick={() => setSheet(g)} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"><Printer className="w-3.5 h-3.5" aria-hidden="true" />{T('Print / PDF')}</button>
            </div>
            <ul className="space-y-1.5">
              {g.items.map((r) => (
                <li key={r.id} className="flex items-start gap-2 text-sm">
                  <Pill className="w-4 h-4 mt-0.5 shrink-0 text-teal-600" aria-hidden="true" />
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium text-gray-900">{r.medicationName}</span>
                    <span className="block text-xs text-gray-500">{[r.dosage, r.frequency, r.duration, r.instructions].filter(Boolean).join(' · ')}</span>
                  </span>
                  {r.mine && <button type="button" onClick={() => removeSaved(r.id)} className="text-xs font-medium text-red-600" aria-label={`${T('Remove')}: ${r.medicationName}`}>{T('Remove')}</button>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {manage && <MedicationList onClose={() => setManage(false)} onChanged={loadMeds} />}
      {sheet && <PrescriptionSheet patientName={ticket.Patient?.fullName} doctorName={sheet.authorName} specialty={sheet.specialty} department={sheet.department} date={sheet.at} items={sheet.items} onClose={() => setSheet(null)} />}
    </section>
  );
}
