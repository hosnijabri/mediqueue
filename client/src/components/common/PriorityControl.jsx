import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../config/apiClient';

/** Urgent badge + "mark / remove urgent" (reason required) + audit history. ADMIN and DOCTOR only (enforced by the API). */
export default function PriorityControl({ ticket, onChanged }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(null);
  const [err, setErr] = useState('');
  const closed = ['COMPLETED', 'CANCELLED'].includes(ticket.status);

  async function change(priority) {
    let reason = '';
    if (priority === 'URGENT') {
      reason = (window.prompt(t('priority.reasonPrompt', 'Reason for urgent priority:')) || '').trim();
      if (!reason) return;
    }
    setBusy(true); setErr('');
    try { await api.patch(`/api/clinical/tickets/${ticket.id}/priority`, { priority, reason }); onChanged?.(); }
    catch (ex) { setErr(ex.response?.data?.message || t('priority.failed', 'Could not change priority.')); }
    finally { setBusy(false); }
  }

  async function toggleHistory() {
    if (history) return setHistory(null);
    try { setHistory((await api.get(`/api/clinical/tickets/${ticket.id}/priority-history`)).data.data); }
    catch { setErr(t('priority.failed', 'Could not change priority.')); }
  }

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        {ticket.urgent && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">{t('priority.urgent', 'Urgent')}</span>}
        {!closed && (
          <button disabled={busy} onClick={() => change(ticket.urgent ? 'STANDARD' : 'URGENT')}
            className="text-xs font-medium text-red-700 hover:underline disabled:opacity-50">
            {ticket.urgent ? t('priority.remove', 'Remove urgent') : t('priority.mark', 'Mark urgent')}
          </button>
        )}
        <button onClick={toggleHistory} className="text-xs text-gray-500 hover:underline">{t('priority.history', 'History')}</button>
      </div>
      {ticket.urgent && ticket.priorityReason && <p className="text-xs text-gray-500 mt-1">{t('priority.reason', 'Reason')}: {ticket.priorityReason}</p>}
      {err && <p className="text-xs text-red-600 mt-1">{err}</p>}
      {history && (
        <ul className="mt-1 text-xs text-gray-600 space-y-0.5">
          {history.length === 0 && <li>{t('priority.noHistory', 'No changes yet.')}</li>}
          {history.map((h) => (
            <li key={h.id}>
              {new Date(h.createdAt).toLocaleString()} · {h.type === 'PRIORITY_ASSIGNED' ? t('priority.urgent', 'Urgent') : t('priority.standard', 'Standard')} · {h.User?.fullName}
              {h.details?.reason ? ` — ${h.details.reason}` : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
