import { useState } from 'react';
import { useTranslation } from 'react-i18next';

function Stars({ label, value, onChange }) {
  return (
    <div>
      <p className="text-sm font-medium text-gray-700 mb-1">{label}</p>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n}`} onClick={() => onChange(n)}
            className={`text-3xl leading-none p-1 ${n <= value ? 'text-amber-400' : 'text-gray-300'}`}>★</button>
        ))}
      </div>
    </div>
  );
}

/** Shared by the website and the Android app. `submit(payload)` posts to the right API; one submission per consultation (server-enforced). */
export default function FeedbackForm({ submit, onDone }) {
  const { t } = useTranslation();
  const [consultationRating, setC] = useState(0);
  const [waitingRating, setW] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function send(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await submit({ consultationRating, waitingRating, comment }); onDone?.(); }
    catch (ex) { setErr(ex.response?.data?.message || t('feedback.failed', 'Could not send your feedback.')); setBusy(false); }
  }

  return (
    <form onSubmit={send} className="space-y-3 text-start bg-white border border-gray-100 rounded-2xl p-4 mt-4">
      <p className="font-semibold text-gray-900">{t('feedback.howWas', 'How was your visit?')}</p>
      <Stars label={t('feedback.rateConsultation', 'Your consultation')} value={consultationRating} onChange={setC} />
      <Stars label={t('feedback.rateWaiting', 'Your waiting experience')} value={waitingRating} onChange={setW} />
      <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={2}
        placeholder={t('feedback.comment', 'Comment (optional)')}
        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-500 outline-none" />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button disabled={busy || !consultationRating || !waitingRating}
        className="w-full py-2.5 bg-teal-600 text-white rounded-xl text-sm font-semibold disabled:opacity-50">
        {t('feedback.send', 'Send feedback')}
      </button>
    </form>
  );
}
