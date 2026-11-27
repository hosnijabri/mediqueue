// ── Check-In Page ─────────────────────────────────────────────────────────
// Patient enters their reference code when they arrive at hospital.
// Calls POST /api/reservations/checkin — returns a real QueueTicket from PostgreSQL.

import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ScanLine, CheckCircle2, Hash, ArrowRight } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import Button from '../../components/common/Button';
import api from '../../config/apiClient';

export default function CheckInPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const lang = i18n.language;

  // Pre-fill from confirmation page (optional)
  const [refCode,   setRefCode]   = useState(location.state?.refCode || '');
  const [phone,     setPhone]     = useState('');
  const [error,     setError]     = useState('');
  const [loading,   setLoading]   = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);
  const [ticket,    setTicket]    = useState(null);

  const handleCheckIn = async (e) => {
    e.preventDefault();
    setError('');

    if (!refCode.trim()) {
      setError(lang === 'ar' ? 'أدخل الرمز المرجعي' : 'Please enter your reference code');
      return;
    }
    if (!refCode.toUpperCase().startsWith('MQ-')) {
      setError(lang === 'ar' ? 'رمز غير صالح. يجب أن يبدأ بـ MQ-' : 'Invalid code. Must start with MQ-');
      return;
    }
    if (!phone.trim()) {
      setError(lang === 'ar' ? 'أدخل رقم الهاتف المستخدم عند الحجز' : 'Enter the phone number used for the booking');
      return;
    }

    setLoading(true);

    try {
      const res = await api.post('/reservations/checkin', { reference: refCode.trim().toUpperCase(), phone: phone.trim() });
      if (res.data.success) {
        setTicket(res.data.data);
        setCheckedIn(true);
      } else {
        setError(res.data.message || 'Check-in failed. Please try again.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Check-in failed. Please verify your reference code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageLayout>
      <section className="py-10 lg:py-16 bg-gray-50 min-h-[80vh]">
        <div className="max-w-md mx-auto px-4 sm:px-6">

          {!checkedIn ? (
            /* ── Check-In Form ── */
            <>
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-16 h-16
                                bg-teal-100 rounded-2xl mb-4">
                  <ScanLine className="w-8 h-8 text-teal-600" />
                </div>
                <h1 className="text-2xl font-extrabold text-gray-900 mb-2">
                  {t('checkin.title')}
                </h1>
                <p className="text-gray-500 text-sm">{t('checkin.subtitle')}</p>
              </div>

              <form onSubmit={handleCheckIn} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    {lang === 'ar' ? 'الرمز المرجعي' : 'Reference Code'}
                  </label>
                  <input
                    type="text"
                    value={refCode}
                    onChange={(e) => { setRefCode(e.target.value.toUpperCase()); setError(''); }}
                    placeholder={t('checkin.refPlaceholder')}
                    className={`w-full px-4 py-3.5 text-center text-lg font-mono font-bold
                                border rounded-xl tracking-widest uppercase
                                focus:outline-none focus:ring-2 focus:ring-teal-500
                                ${error ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-white'}`}
                  />
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    {lang === 'ar' ? 'رقم الهاتف' : 'Phone Number'}
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value); setError(''); }}
                    placeholder={lang === 'ar' ? 'رقم الهاتف المستخدم عند الحجز' : 'Phone used for the booking'}
                    className={`w-full px-4 py-3.5 text-center border rounded-xl
                                focus:outline-none focus:ring-2 focus:ring-teal-500
                                ${error ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-white'}`}
                  />
                  {error && <p className="text-xs text-red-600 mt-1.5">{error}</p>}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={loading}
                  className="w-full"
                >
                  {loading ? t('checkin.checking') : t('checkin.submitBtn')}
                </Button>

                <p className="text-xs text-center text-gray-400 mt-4">
                  {t('checkin.noRef')}
                </p>
              </form>
            </>
          ) : (
            /* ── Success: Ticket Received ── */
            <>
              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-20 h-20
                                bg-green-100 rounded-full mb-4">
                  <CheckCircle2 className="w-10 h-10 text-green-600" />
                </div>
                <h1 className="text-2xl font-extrabold text-gray-900 mb-1">
                  {t('checkin.successTitle')}
                </h1>
                {ticket?.doctorName && (
                  <p className="text-sm text-gray-500">
                    Dr. {ticket.doctorName} — {ticket.departmentName}
                  </p>
                )}
              </div>

              {/* Ticket Card */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">

                {/* Ticket Number */}
                <div className="bg-gradient-to-r from-teal-500 to-teal-700 px-6 py-8 text-center">
                  <p className="text-teal-100 text-sm font-medium mb-2">
                    {t('checkin.ticketLabel')}
                  </p>
                  <div className="inline-flex items-center gap-2">
                    <Hash className="w-8 h-8 text-white/70" />
                    <span className="text-6xl font-extrabold text-white font-mono">
                      {ticket.ticketNumber}
                    </span>
                  </div>
                  {ticket.reference && (
                    <p className="text-teal-200 text-xs mt-2 font-mono tracking-widest">{ticket.reference}</p>
                  )}
                </div>

                {/* Details */}
                <div className="p-6 grid grid-cols-3 gap-4 text-center">
                  <StatBox label={t('checkin.positionLabel')}
                           value={`${ticket.position}/${ticket.total}`} />
                  <StatBox label={t('checkin.estWait')}
                           value={`${ticket.estWaitMins}`}
                           unit={t('checkin.minutes')} />
                  <StatBox label={lang === 'ar' ? 'وقت الوصول' : 'Checked In'}
                           value={ticket.checkedInAt} />
                </div>

                <div className="px-6 pb-6">
                  <Button
                    variant="primary"
                    size="lg"
                    className="w-full"
                    icon={<ArrowRight className="w-5 h-5" />}
                    onClick={() => navigate('/queue', { state: { ticket } })}
                  >
                    {t('checkin.trackBtn')}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </PageLayout>
  );
}

function StatBox({ label, value, unit }) {
  return (
    <div className="p-3 bg-gray-50 rounded-xl">
      <p className="text-xs text-gray-500 mb-1 font-medium">{label}</p>
      <p className="text-xl font-bold text-teal-700">{value}</p>
      {unit && <p className="text-xs text-gray-400">{unit}</p>}
    </div>
  );
}
