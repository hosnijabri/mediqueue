// ── Queue Tracking Page ───────────────────────────────────────────────────
// Shows the patient their live position in the queue.
// Phase 8: Connected to Socket.IO — updates in real time without page refresh.
// Data source: GET /api/queue/ticket/:ticketId + Socket.IO events.

import { useState, useEffect, useCallback } from 'react';
import FeedbackForm from '../../components/common/FeedbackForm';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Wifi, WifiOff, Clock, Hash, Users, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import { useSocket } from '../../context/SocketContext';
import api from '../../config/apiClient';

// Status badge config — matches DB enum values
const STATUS_CONFIG = {
  WAITING:         { color: 'bg-blue-100 text-blue-700',   dot: 'bg-blue-500',   label: 'Waiting' },
  CALLED:          { color: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500',  label: 'Called — Please come in!' },
  IN_CONSULTATION: { color: 'bg-green-100 text-green-700', dot: 'bg-green-500',  label: 'In Consultation' },
  COMPLETED:       { color: 'bg-gray-100 text-gray-500',   dot: 'bg-gray-400',   label: 'Completed' },
  CANCELLED:       { color: 'bg-red-100 text-red-600',     dot: 'bg-red-400',    label: 'Cancelled' },
};

// Queue list row status colours (simplified label)
const STATUS_SHORT = {
  WAITING:         { color: 'bg-blue-50 text-blue-700',   label: 'Waiting' },
  CALLED:          { color: 'bg-amber-50 text-amber-700', label: 'Called' },
  IN_CONSULTATION: { color: 'bg-green-50 text-green-700', label: 'In Progress' },
  COMPLETED:       { color: 'bg-gray-50 text-gray-500',   label: 'Done' },
  CANCELLED:       { color: 'bg-red-50 text-red-600',     label: 'Cancelled' },
};

export default function QueueTrackingPage() {
  const { t, i18n } = useTranslation();
  const location  = useLocation();
  const navigate  = useNavigate();
  const socketCtx = useSocket();

  // Ticket info passed from CheckInPage via navigation state
  const initialTicket = location.state?.ticket;

  const [ticketData,   setTicketData]   = useState(initialTicket || null);
  const [loading,      setLoading]      = useState(!initialTicket);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated,  setLastUpdated]  = useState(new Date());
  const [notification, setNotification] = useState(null); // banner for CALLED etc.

  const ticketId    = ticketData?.ticketId || ticketData?.id;
  const socketReady = socketCtx?.socket && socketCtx?.isConnected;

  // ── Fetch latest ticket data from DB ───────────────────────────────────────
  const refresh = useCallback(async (silent = false) => {
    if (!ticketId) return;
    if (!silent) setIsRefreshing(true);
    try {
      const res = await api.get(`/queue/ticket/${ticketId}`);
      if (res.data.success) {
        setTicketData(prev => ({ ...prev, ...res.data.data }));
        setLastUpdated(new Date());
      }
    } catch (err) {
      console.error('[QueueTracking] refresh error:', err);
    } finally {
      setIsRefreshing(false);
      setLoading(false);
    }
  }, [ticketId]);

  // ── Initial load ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (ticketId) {
      refresh(false);
    } else {
      // No ticket in state — nothing to show
      setLoading(false);
    }
  }, [ticketId, refresh]);

  // ── Join ticket-specific Socket.IO room ─────────────────────────────────────
  useEffect(() => {
    if (!ticketId || !socketReady) return;
    socketCtx.joinTicketRoom(ticketId);
  }, [ticketId, socketReady, socketCtx]);

  // ── Listen for real-time events ─────────────────────────────────────────────
  useEffect(() => {
    const socket = socketCtx?.socket;
    if (!socket || !ticketId) return;

    function onQueueUpdated(data) {
      if (data.ticketId === ticketId || !data.ticketId) {
        refresh(true);
      }
    }

    function onCalled(data) {
      if (data.ticketId === ticketId) {
        refresh(true);
        setNotification({ type: 'called', message: '📢 You have been called! Please proceed to the consultation room.' });
      }
    }

    function onConsultationStarted(data) {
      if (data.ticketId === ticketId) {
        refresh(true);
        setNotification({ type: 'consultation', message: '🩺 Your consultation has started.' });
      }
    }

    function onConsultationCompleted(data) {
      if (data.ticketId === ticketId) {
        refresh(true);
        setNotification({ type: 'completed', message: '✅ Your consultation is complete. Thank you!' });
      }
    }

    function onNotification(data) {
      if (data.ticketId === ticketId) {
        setNotification({ type: data.type?.toLowerCase(), message: data.message });
        refresh(true);
      }
    }

    // General queue update (broadcast)
    socket.on('queue:updated',           onQueueUpdated);
    socket.on('queue_updated',           onQueueUpdated); // legacy
    // Specific named events
    socket.on('queue:patient_called',    onCalled);
    socket.on('consultation:started',    onConsultationStarted);
    socket.on('consultation:completed',  onConsultationCompleted);
    socket.on('notification:new',        onNotification);

    return () => {
      socket.off('queue:updated',           onQueueUpdated);
      socket.off('queue_updated',           onQueueUpdated);
      socket.off('queue:patient_called',    onCalled);
      socket.off('consultation:started',    onConsultationStarted);
      socket.off('consultation:completed',  onConsultationCompleted);
      socket.off('notification:new',        onNotification);
    };
  }, [socketCtx?.socket, ticketId, refresh]);

  // ── Fallback: poll every 20s if Socket.IO not connected ───────────────────
  useEffect(() => {
    if (!ticketId || socketReady) return;
    const interval = setInterval(() => refresh(true), 20000);
    return () => clearInterval(interval);
  }, [ticketId, socketReady, refresh]);

  // ── No ticket ──────────────────────────────────────────────────────────────
  if (!loading && !ticketId) {
    return (
      <PageLayout>
        <section className="py-16 bg-gray-50 min-h-[70vh] flex items-center justify-center">
          <div className="text-center px-4">
            <p className="text-5xl mb-4">🎫</p>
            <h1 className="text-xl font-bold text-gray-900 mb-2">No active queue ticket</h1>
            <p className="text-gray-500 text-sm mb-6">Please check in first using your reference code.</p>
            <button
              onClick={() => navigate('/checkin')}
              className="px-6 py-2.5 bg-teal-600 text-white rounded-xl font-semibold text-sm hover:bg-teal-700 transition-colors"
            >
              Go to Check-In
            </button>
          </div>
        </section>
      </PageLayout>
    );
  }

  const status    = ticketData?.status || 'WAITING';
  const statusCfg = STATUS_CONFIG[status] || STATUS_CONFIG.WAITING;
  const queueList = ticketData?.queueList || [];

  const nowServing = queueList.find(q => q.status === 'IN_CONSULTATION');
  const upNext     = queueList.find(q => q.status === 'CALLED');

  const totalQ    = ticketData?.total || 0;
  const position  = ticketData?.position || 1;
  const progress  = totalQ > 0 ? Math.max(5, ((totalQ - position) / totalQ) * 100) : 0;

  return (
    <PageLayout>
      <section className="py-8 lg:py-14 bg-gray-50 min-h-[80vh]">
        <div className="max-w-lg mx-auto px-4 sm:px-6">

          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-xl font-extrabold text-gray-900">
              {i18n.language === 'ar' ? 'متابعة دورك' : 'My Queue Position'}
            </h1>

            <div className="flex items-center gap-2">
              {/* Refresh button */}
              <button
                onClick={() => refresh(false)}
                disabled={isRefreshing}
                className="p-1.5 text-gray-400 hover:text-teal-600 transition-colors"
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-teal-500' : ''}`} />
              </button>

              {/* Live indicator */}
              <div className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border
                ${socketReady
                  ? 'text-teal-600 bg-teal-50 border-teal-100'
                  : 'text-gray-400 bg-gray-50 border-gray-100'}`}>
                {socketReady
                  ? <><Wifi className="w-3 h-3" /> Live</>
                  : <><WifiOff className="w-3 h-3" /> Offline</>
                }
              </div>
            </div>
          </div>

          {/* ── Alert notification banner ── */}
          {notification && (
            <div className={`mb-4 p-4 rounded-xl border flex items-start gap-3 ${
              notification.type === 'called' || notification.type === 'patient_called'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : notification.type === 'completed' || notification.type === 'consultation_completed'
                ? 'bg-green-50 border-green-200 text-green-800'
                : 'bg-teal-50 border-teal-200 text-teal-800'
            }`}>
              <span className="text-lg shrink-0">
                {notification.type === 'called' ? '📢' : notification.type === 'completed' ? '✅' : '🩺'}
              </span>
              <div className="flex-1">
                <p className="text-sm font-semibold">{notification.message}</p>
              </div>
              <button onClick={() => setNotification(null)} className="text-current opacity-50 hover:opacity-100 text-lg leading-none">×</button>
            </div>
          )}

          {/* ── My Ticket Card ── */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-6">

            {/* Header gradient */}
            <div className="bg-gradient-to-r from-teal-500 to-teal-700 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-teal-100 text-xs font-medium mb-1">
                    Ticket #{ticketData?.ticketNumber}
                    {ticketData?.reference && <span className="ml-2 font-mono opacity-70">{ticketData.reference}</span>}
                  </p>
                  <p className="text-white font-bold">{ticketData?.doctorName ? `Dr. ${ticketData.doctorName}` : '—'}</p>
                  <p className="text-teal-200 text-sm">{ticketData?.departmentName}</p>
                </div>
                <div className="text-right">
                  <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${statusCfg.color}`}>
                    <span className={`w-2 h-2 rounded-full ${statusCfg.dot} ${status === 'CALLED' ? 'animate-ping' : ''}`} />
                    {statusCfg.label}
                  </div>
                </div>
              </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-3 gap-px bg-gray-100">
              <StatCell icon={<Hash className="w-4 h-4" />}  label="Position"   value={totalQ > 0 ? `${position} / ${totalQ}` : '—'} />
              <StatCell icon={<Clock className="w-4 h-4" />} label="Est. Wait"  value={ticketData?.estWaitMins != null ? `~${ticketData.estWaitMins} min` : '—'} />
              <StatCell icon={<Users className="w-4 h-4" />} label="Checked In" value={
                ticketData?.checkedInAt
                  ? new Date(ticketData.checkedInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : '—'
              } />
            </div>

            {/* Progress bar */}
            <div className="p-5">
              <div className="flex justify-between text-xs text-gray-500 mb-2">
                <span>Now serving: {nowServing ? `#${nowServing.ticketNumber}` : '—'}</span>
                <span>Up next: {upNext ? `#${upNext.ticketNumber}` : '—'}</span>
              </div>
              <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-teal-400 to-teal-600 rounded-full transition-all duration-1000"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>

          {/* ── Queue List ── */}
          {queueList.length > 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-50">
                <h2 className="font-bold text-gray-900 text-sm">Current Queue</h2>
              </div>
              <div className="divide-y divide-gray-50">
                {queueList.map((item, idx) => {
                  const cfg  = STATUS_SHORT[item.status] || STATUS_SHORT.WAITING;
                  const isMe = item.isMe;
                  return (
                    <div key={idx}
                         className={`flex items-center gap-3 px-5 py-3.5 transition-colors
                                     ${isMe ? 'bg-teal-50 border-l-4 border-teal-500' : 'hover:bg-gray-50'}`}>
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold
                                       ${isMe ? 'bg-teal-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
                        #{item.ticketNumber}
                      </div>
                      <div className="flex-1">
                        <p className={`text-sm font-semibold ${isMe ? 'text-teal-800' : 'text-gray-800'}`}>
                          {isMe ? '← You' : `Ticket #${item.ticketNumber}`}
                        </p>
                      </div>
                      <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium ${cfg.color}`}>
                        {cfg.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Last updated */}
          <p className="text-center text-xs text-gray-400 mt-4">
            Last updated: {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            {!socketReady && ' · Auto-refreshes every 20s'}
          </p>

          {status === 'COMPLETED' && ticketData?.consultation && !ticketData.feedbackGiven && (
            <FeedbackForm submit={(p) => api.post(`/queue/ticket/${ticketId}/feedback`, p)} onDone={() => setTicketData((prev) => ({ ...prev, feedbackGiven: true }))} />
          )}

          {/* Completed state */}
          {(status === 'COMPLETED' || status === 'CANCELLED') && (
            <div className="mt-4 p-4 bg-gray-50 border border-gray-100 rounded-xl text-center">
              {status === 'COMPLETED' ? (
                <>
                  <CheckCircle className="w-8 h-8 text-green-600 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-gray-800">Consultation complete. Thank you!</p>
                </>
              ) : (
                <>
                  <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-gray-800">This ticket has been cancelled.</p>
                </>
              )}
              <button
                onClick={() => navigate('/')}
                className="mt-3 text-xs text-teal-600 font-semibold hover:underline"
              >
                Return to Home
              </button>
            </div>
          )}
        </div>
      </section>
    </PageLayout>
  );
}

function StatCell({ icon, label, value }) {
  return (
    <div className="bg-white p-3 text-center">
      <div className="flex justify-center text-teal-500 mb-1">{icon}</div>
      <p className="text-xs text-gray-400 mb-0.5">{label}</p>
      <p className="text-sm font-bold text-gray-800">{value}</p>
    </div>
  );
}
