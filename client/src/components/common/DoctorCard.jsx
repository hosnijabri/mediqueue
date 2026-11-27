// ── DoctorCard Component ───────────────────────────────────────────────────
// Displays a single doctor with their status, rating, and booking button.

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Star, Clock, Users, CheckCircle, XCircle } from 'lucide-react';
import Button from './Button';

// Generates initials avatar when no photo is available
function AvatarPlaceholder({ name }) {
  const initials = name
    .split(' ')
    .filter((w) => w.startsWith('Dr.') === false) // skip "Dr."
    .slice(0, 2)
    .map((w) => w[0])
    .join('');

  return (
    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-400 to-teal-600
                    flex items-center justify-center text-white text-xl font-bold shadow-md">
      {initials}
    </div>
  );
}

export default function DoctorCard({ doctor }) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;

  const name = typeof doctor.name === 'string'
    ? doctor.name
    : (doctor.name?.[lang] || doctor.name?.en || doctor.fullName || '');

  const specialization = typeof doctor.specialization === 'string'
    ? doctor.specialization
    : (doctor.specialization?.[lang] || doctor.specialization?.en || doctor.specialty || '');

  const experienceYears = typeof doctor.experience === 'number' ? doctor.experience : 5;
  const patientsCount = typeof doctor.patientsToday === 'number' ? doctor.patientsToday : 0;
  const isAvailable = doctor.isAvailable !== undefined ? doctor.isAvailable : doctor.isActive !== false;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm
                    hover:shadow-lg hover:-translate-y-1 transition-all duration-300 p-5">
      {/* Top row: avatar + name + status */}
      <div className="flex items-start gap-4 mb-4">
        <AvatarPlaceholder name={name} />

        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-gray-900 text-base leading-tight truncate">{name}</h3>
          <p className="text-sm text-teal-600 font-medium mt-0.5">{specialization}</p>

          {/* Availability badge */}
          <div className={`inline-flex items-center gap-1 mt-2 px-2 py-0.5 rounded-full text-xs font-medium
                           ${isAvailable
                              ? 'bg-green-50 text-green-700'
                              : 'bg-orange-50 text-orange-700'
                           }`}>
            {isAvailable
              ? <><CheckCircle className="w-3 h-3" /> {t('doctors.available')}</>
              : <><XCircle    className="w-3 h-3" /> {t('doctors.busy')}</>
            }
          </div>
        </div>

        {/* Rating */}
        <div className="flex items-center gap-1 text-amber-500 shrink-0">
          <Star className="w-4 h-4 fill-amber-400" />
          <span className="text-sm font-semibold text-gray-700">{doctor.rating || 4.9}</span>
        </div>
      </div>

      {/* Stats row */}
      <div className="flex items-center gap-4 py-3 border-y border-gray-50 mb-4">
        <div className="flex items-center gap-1.5 text-sm text-gray-500">
          <Clock className="w-4 h-4 text-gray-400" />
          <span>{t('doctors.experience', { years: experienceYears })}</span>
        </div>
        <div className="flex items-center gap-1.5 text-sm text-gray-500">
          <Users className="w-4 h-4 text-gray-400" />
          <span>{t('doctors.patients', { count: patientsCount })}</span>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2">
        <Link
          to={`/reservation?doctor=${doctor.id}`}
          className="flex-1"
        >
          <Button variant="primary" size="sm" className="w-full justify-center">
            {t('doctors.bookNow')}
          </Button>
        </Link>
        <Link
          to={`/queue?doctor=${doctor.id}`}
          className="flex-1"
        >
          <Button variant="outline" size="sm" className="w-full justify-center">
            {t('doctors.viewQueue')}
          </Button>
        </Link>
      </div>
    </div>
  );
}
