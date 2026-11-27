/**
 * Alert bell for the dashboard header. Alerts come from GET /api/admin/notifications (admin: whole clinic) or /api/clinical/doctor/notifications (doctor: own
 * patients only): new queue tickets, new bookings, long waits and poor feedback from the last 24 hours.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarPlus, Clock, Star, UserPlus } from 'lucide-react';
import api from '../../config/apiClient';
import { useSocket } from '../../context/SocketContext';
import { T } from '../../i18n/adminDict';

const META = {
  new_ticket: { icon: UserPlus, tone: 'text-[var(--cp-primary)]', label: 'New in queue' },
  new_reservation: { icon: CalendarPlus, tone: 'text-[var(--cp-primary)]', label: 'New booking' },
  long_wait: { icon: Clock, tone: 'text-[var(--warn-text)]', label: 'Long wait' },
  poor_feedback: { icon: Star, tone: 'text-[var(--err-text)]', label: 'Poor feedback' },
};
const QUEUE_EVENTS =['queue:updated', 'queue_updated', 'reservation:created', 'reservation_created', 'queue:patient_checked_in', 'consultation:completed'];

export default function NotificationBell({ endpoint = '/api/admin/notifications' }) {
  const { socket } = useSocket() || {};
  const [data, setData] = useState({ count: 0, items: [] });
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => { try { return Number(localStorage.getItem('mediqueue_notif_seen')) || 0; } catch { return 0; } });
  const box = useRef(null);
  // Badge = alerts newer than the last time the bell was opened (long waits count while they last).
  const unread = data.items.filter((n) => n.type === 'long_wait' || new Date(n.at).getTime() > seen).length;
  const toggle = () => {
    if (!open) { const t = Date.now(); setSeen(t); try { localStorage.setItem('mediqueue_notif_seen', String(t)); } catch { /* private mode */ } }
    setOpen(!open);
  };

  const load = useCallback(() => {
    api.get(endpoint).then((r) => setData(r.data.data)).catch(() => { /* keep the last alerts */ });
  }, [endpoint]);

  useEffect(() => { load(); const i = setInterval(load, 60000); return () => clearInterval(i); }, [load]);
  useEffect(() => {
    if (!socket) return;
    let timer;
    const soon = () => { clearTimeout(timer); timer = setTimeout(load, 1500); };
    QUEUE_EVENTS.forEach((e) => socket.on(e, soon));
    return () => { clearTimeout(timer); QUEUE_EVENTS.forEach((e) => socket.off(e, soon)); };
  }, [socket, load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={toggle} aria-haspopup="true" aria-expanded={open} aria-label={`${T('Notifications')}${unread ? ` (${unread})` : ''}`}
        className="relative w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--cp-line)] bg-[var(--cp-card)] text-[var(--cp-secondary)] hover:text-[var(--cp-text)] hover:bg-[var(--cp-elev)]">
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unread > 0 && <span className="absolute -top-1 -end-1 min-w-4 h-4 px-1 rounded-full bg-[var(--err)] text-white text-[10px] font-semibold leading-4 text-center">{unread}</span>}
      </button>

      {open && (
        <div role="menu" className="absolute end-0 top-11 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--cp-line)] bg-[var(--cp-card)] shadow-lg overflow-hidden" style={{ animation: 'cp-pop .18s ease-out' }}>
          <p className="px-4 py-3 text-sm font-semibold text-[var(--cp-text)] border-b border-[var(--cp-line)]">{T('Notifications')}</p>
          {data.items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-center text-[var(--cp-muted)]">{T('No alerts right now.')}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto divide-y divide-gray-100">
              {data.items.map((n) => (
                <li key={n.id}>
                  <Link to={n.link} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 text-sm hover:bg-[var(--cp-elev)]">
                    {(() => { const I = META[n.type].icon; return <I className={`w-4 h-4 mt-0.5 shrink-0 ${META[n.type].tone}`} aria-hidden="true" />; })()}
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-[var(--cp-muted)] uppercase tracking-wide">{T(META[n.type].label)}</span>
                      <span className="block text-[var(--cp-text)]">
                        {n.type === 'new_ticket' && T('{patient} joined the queue for {doctor} (ticket {n})', { patient: n.patient, doctor: n.doctor, n: n.ticketNumber })}
                        {n.type === 'new_reservation' && T('{patient} booked with {doctor} ({ref})', { patient: n.patient, doctor: n.doctor, ref: n.reference })}
                        {n.type === 'long_wait' && T('{patient} (ticket {n}) has waited {min} min for {doctor}', { patient: n.patient, n: n.ticketNumber, min: n.minutes, doctor: n.doctor })}
                        {n.type === 'poor_feedback' && T('Low rating for {doctor}: consultation {c}/5, waiting {w}/5', { doctor: n.doctor, c: n.consultationRating, w: n.waitingRating })}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
