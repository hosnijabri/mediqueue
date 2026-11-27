import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../config/apiClient';

const Stars = ({ n }) => <span className="text-amber-500" aria-label={`${n}/5`}>{'★'.repeat(n)}<span className="text-gray-300">{'★'.repeat(5 - n)}</span></span>;

export default function AdminFeedbackPage() {
  const { t } = useTranslation();
  const [fb, setFb] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/api/clinical/feedback').then((r) => setFb(r.data.data)).catch((e) => setError(e.response?.data?.message || 'Failed to load feedback.')); }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-gray-900">{t('feedback.title', 'Patient feedback')}</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {fb && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[[t('feedback.responses', 'Responses'), fb.count], [t('feedback.consultation', 'Consultation'), fb.avgConsultation ?? '—'], [t('feedback.waiting', 'Waiting'), fb.avgWaiting ?? '—']].map(([k, v]) => (
              <div key={k} className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm"><p className="text-xs text-gray-500">{k}</p><p className="text-2xl font-extrabold text-teal-600">{v}</p></div>
            ))}
          </div>
          <div className="bg-white border border-gray-100 rounded-2xl shadow-sm divide-y divide-gray-100">
            {fb.items.length === 0 && <p className="p-4 text-sm text-gray-500">{t('feedback.none', 'No feedback yet.')}</p>}
            {fb.items.map((i) => (
              <div key={i.id} className="p-4 text-sm">
                <p className="text-xs text-gray-500">{new Date(i.createdAt).toLocaleString()} · {i.doctorName}</p>
                <p>{t('feedback.consultation', 'Consultation')} <Stars n={i.consultationRating} /> · {t('feedback.waiting', 'Waiting')} <Stars n={i.waitingRating} /></p>
                {i.comment && <p className="text-gray-700 mt-1">“{i.comment}”</p>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
