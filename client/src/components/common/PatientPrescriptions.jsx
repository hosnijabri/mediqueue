/**
 * A patient's own prescriptions, newest first, with a printable/PDF sheet for each.
 * `load` returns { patientName, groups } (web: signed-in patient, app: linked booking).
 * The app's WebView cannot print, so it passes canPrint={false}.
 */
import { useEffect, useState } from 'react';
import { Pill, Printer } from 'lucide-react';
import PrescriptionSheet from '../doctor/PrescriptionSheet';
import { T } from '../../i18n/adminDict';
import i18n from '../../i18n';

export default function PatientPrescriptions({ load, canPrint = true }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null);

  useEffect(() => {
    let live = true;
    load().then((d) => { if (live) setData(d); }).catch(() => { if (live) setError(T('Could not load prescriptions.')); });
    return () => { live = false; };
  }, [load]);

  const lang = i18n.language?.slice(0, 2) || 'en';
  if (error) return <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-xl p-3">{error}</p>;
  if (!data) return <p className="text-sm text-gray-500" role="status">{T('Loading…')}</p>;
  if (data.groups.length === 0) return <p className="text-sm text-gray-500">{T('No prescriptions yet.')}</p>;

  return (
    <>
      <ul className="space-y-3">
        {data.groups.map((g) => (
          <li key={g.consultationId} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900">{new Date(g.date).toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' })}</p>
                <p className="text-xs text-gray-500">{T('Prescribed by {doctor}', { doctor: g.doctorName })}{(g.specialty || g.department) ? ` · ${g.specialty || g.department}` : ''}</p>
              </div>
              {canPrint && (
                <button type="button" onClick={() => setSheet(g)} className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 text-xs font-semibold text-teal-700 hover:bg-teal-50">
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />{T('Print / PDF')}
                </button>
              )}
            </div>
            <ul className="space-y-2">
              {g.items.map((it) => (
                <li key={it.id} className="flex items-start gap-2.5 text-sm">
                  <Pill className="w-4 h-4 mt-0.5 shrink-0 text-teal-600" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-medium text-gray-900">{it.medicationName}</span>
                    <span className="block text-xs text-gray-500">{[it.dosage, it.frequency, it.duration].filter(Boolean).join(' · ')}</span>
                    {it.instructions && <span className="block text-xs text-gray-500">{it.instructions}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {sheet && <PrescriptionSheet patientName={data.patientName} doctorName={sheet.doctorName} specialty={sheet.specialty} department={sheet.department} date={sheet.date} items={sheet.items} onClose={() => setSheet(null)} />}
    </>
  );
}
