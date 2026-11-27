/**
 * Printable prescription (A4). Shown full-screen over the app; "Print / PDF" uses the browser's print dialog,
 * which also offers "Save as PDF". Print CSS (index.css) hides the rest of the app and this toolbar.
 */
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, Stethoscope } from 'lucide-react';
import { T } from '../../i18n/adminDict';
import i18n from '../../i18n';

export default function PrescriptionSheet({ patientName, doctorName, specialty, department, date, items, allergies, canPrint = true, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const lang = i18n.language?.slice(0, 2) || 'en';
  const when = new Date(date).toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' });
  const th = 'text-start text-xs font-semibold uppercase tracking-wide text-gray-500 py-2 pe-3 border-b border-gray-300';
  const td = 'py-2.5 pe-3 align-top border-b border-gray-100 text-sm text-gray-800';

  return createPortal(
    <div className="rx-portal" role="dialog" aria-modal="true" aria-label={T('Prescription')}>
      <div className="rx-toolbar sticky top-0 z-10 flex items-center justify-end gap-2 px-4 py-3 bg-gray-900/95">
        {canPrint && (
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-teal-500 text-white text-sm font-semibold hover:bg-teal-400">
            <Printer className="w-4 h-4" aria-hidden="true" />{T('Print / PDF')}
          </button>
        )}
        <button type="button" onClick={onClose} className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-white/10 text-white text-sm font-semibold hover:bg-white/20">
          <X className="w-4 h-4" aria-hidden="true" />{T('Close')}
        </button>
      </div>

      <article className="rx-sheet mx-auto bg-white text-gray-900 my-6 px-10 py-10 max-w-[794px] shadow-lg print:shadow-none print:my-0 print:max-w-none print:p-0">
        <header className="flex items-start justify-between gap-6 pb-5 border-b-2 border-teal-600">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-xl bg-teal-600 text-white inline-flex items-center justify-center"><Stethoscope className="w-6 h-6" aria-hidden="true" /></span>
            <div>
              <p className="text-xl font-bold tracking-tight">Medi<span className="text-teal-600">Queue</span></p>
              <p className="text-xs text-gray-500">{T('Prescription')}</p>
            </div>
          </div>
          <p className="text-sm text-gray-600 text-end">{T('Date')}<br /><span className="font-semibold text-gray-900">{when}</span></p>
        </header>

        <section className="grid grid-cols-2 gap-6 py-5 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">{T('Patient')}</p>
            <p className="text-base font-semibold">{patientName}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">{T('Doctor')}</p>
            <p className="text-base font-semibold">{doctorName}</p>
            {(specialty || department) && <p className="text-gray-600">{[specialty, department].filter(Boolean).join(' · ')}</p>}
          </div>
        </section>

        {allergies && <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>{T('Allergies recorded')}:</b> {allergies}</p>}

        <table className="w-full border-collapse">
          <thead>
            <tr><th className={th}>{T('Medication')}</th><th className={th}>{T('Dosage')}</th><th className={th}>{T('Frequency')}</th><th className={th}>{T('Duration')}</th></tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td className={td}><span className="font-semibold">{it.medicationName}</span>{it.instructions && <span className="block text-xs text-gray-500 mt-0.5">{T('Instructions')}: {it.instructions}</span>}</td>
                <td className={td}>{it.dosage || '—'}</td><td className={td}>{it.frequency || '—'}</td><td className={td}>{it.duration || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="mt-16 flex items-end justify-between gap-8">
          <p className="text-xs text-gray-500 max-w-[55%]">{T("Follow the doctor's instructions. Ask your doctor or pharmacist if you are unsure.")}</p>
          <div className="w-56 text-center"><div className="border-t border-gray-400 pt-1 text-xs text-gray-600">{T('Doctor signature')}</div></div>
        </footer>
      </article>
    </div>,
    document.body,
  );
}
