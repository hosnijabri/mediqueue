// ── Confirmation Page ─────────────────────────────────────────────────────
// Shown after a successful reservation.
// Clearly tells the patient: this is NOT a queue ticket yet — they must check in.

import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2, AlertTriangle, Calendar, User, Building2,
  QrCode, Home, ArrowRight
} from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import Button from '../../components/common/Button';

export default function ConfirmationPage() {
  const { t } = useTranslation();
  const navigate  = useNavigate();
  const location  = useLocation();

  // Data passed from ReservationPage via navigate(state)
  const data = location.state;

  // Guard: if someone navigates directly to /confirmation without data, redirect
  if (!data?.refCode) {
    return (
      <PageLayout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-500 mb-4">No reservation data found.</p>
            <Link to="/reservation">
              <Button variant="primary">Make a Reservation</Button>
            </Link>
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <section className="py-10 lg:py-16 bg-gray-50 min-h-[80vh]">
        <div className="max-w-lg mx-auto px-4 sm:px-6">

          {/* Success Icon */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-20 h-20
                            bg-green-100 rounded-full mb-4">
              <CheckCircle2 className="w-10 h-10 text-green-600" />
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-gray-900">
              {t('confirmation.title')}
            </h1>
          </div>

          {/* Main Card */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">

            {/* Reference Number Banner */}
            <div className="bg-teal-600 px-6 py-8 text-center">
              <p className="text-teal-100 text-sm font-medium mb-2">
                {t('confirmation.subtitle')}
              </p>
              <div className="inline-flex items-center gap-3 bg-white/20 backdrop-blur-sm
                              rounded-2xl px-8 py-4">
                <QrCode className="w-8 h-8 text-white/80" />
                <span className="text-3xl font-mono font-extrabold text-white tracking-widest">
                  {data.refCode}
                </span>
              </div>
              <p className="text-teal-200 text-xs mt-3">{t('confirmation.saveNote')}</p>
            </div>

            {/* ⚠️ Important Notice */}
            <div className="mx-6 mt-5 p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <div className="flex gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-amber-800 mb-1">
                    {t('confirmation.important')}
                  </p>
                  <p className="text-sm text-amber-700 leading-relaxed">
                    {t('confirmation.instruction')}
                  </p>
                </div>
              </div>
            </div>

            {/* Appointment Details */}
            <div className="px-6 py-5 space-y-3">
              <DetailRow icon={User}      label={t('confirmation.doctorLabel')} value={data.doctorName} />
              <DetailRow icon={Building2} label={t('confirmation.deptLabel')}   value={data.departmentName} />
              <DetailRow icon={Calendar}  label={t('confirmation.dateLabel')}   value={new Date(data.date).toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} />
            </div>

            {/* Action Buttons */}
            <div className="px-6 pb-6 flex flex-col gap-3">
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                icon={<ArrowRight className="w-5 h-5" />}
                onClick={() => navigate('/checkin', { state: { refCode: data.refCode } })}
              >
                {t('confirmation.checkInBtn')}
              </Button>
              <Link to="/">
                <Button variant="ghost" size="lg" className="w-full" icon={<Home className="w-4 h-4" />}>
                  {t('confirmation.homeBtn')}
                </Button>
              </Link>
            </div>
          </div>

          {/* Demo notice */}
          {data.isDemoData && (
            <p className="text-center text-xs text-gray-400 mt-4">
              ⚠️ Demo mode — this reference code is not stored in any database yet.
            </p>
          )}
        </div>
      </section>
    </PageLayout>
  );
}

function DetailRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
      <div className="w-8 h-8 bg-teal-50 rounded-lg flex items-center justify-center shrink-0">
        <Icon className="w-4 h-4 text-teal-600" />
      </div>
      <div>
        <p className="text-xs text-gray-400 font-medium">{label}</p>
        <p className="text-sm font-semibold text-gray-800">{value}</p>
      </div>
    </div>
  );
}
