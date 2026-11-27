// ── DepartmentCard Component ───────────────────────────────────────────────
// Displays a single hospital department as a clickable card.
// Used on: HomePage (featured departments) and DepartmentsPage (all departments)

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Heart, Sparkles, Brain, Bone, Baby, Eye, Stethoscope, ScanLine,
  ArrowRight, ChevronRight
} from 'lucide-react';

// Maps icon names (stored in DB) to Lucide components
const iconMap = {
  Heart, Sparkles, Brain, Bone, Baby, Eye, Stethoscope, ScanLine,
};

// Maps color names to Tailwind classes
// (Tailwind needs full class names — can't build them dynamically)
const colorMap = {
  rose:   { bg: 'bg-rose-50',   icon: 'bg-rose-100   text-rose-600',   border: 'border-rose-100'   },
  amber:  { bg: 'bg-amber-50',  icon: 'bg-amber-100  text-amber-600',  border: 'border-amber-100'  },
  violet: { bg: 'bg-violet-50', icon: 'bg-violet-100 text-violet-600', border: 'border-violet-100' },
  blue:   { bg: 'bg-blue-50',   icon: 'bg-blue-100   text-blue-600',   border: 'border-blue-100'   },
  green:  { bg: 'bg-green-50',  icon: 'bg-green-100  text-green-600',  border: 'border-green-100'  },
  cyan:   { bg: 'bg-cyan-50',   icon: 'bg-cyan-100   text-cyan-600',   border: 'border-cyan-100'   },
  teal:   { bg: 'bg-teal-50',   icon: 'bg-teal-100   text-teal-600',   border: 'border-teal-100'   },
  indigo: { bg: 'bg-indigo-50', icon: 'bg-indigo-100 text-indigo-600', border: 'border-indigo-100' },
};

export default function DepartmentCard({ department }) {
  const { i18n, t } = useTranslation();
  const lang    = i18n.language;
  const Icon    = iconMap[department.icon] || Stethoscope;
  const colors  = colorMap[department.color] || colorMap.teal;

  const name = typeof department.name === 'string'
    ? department.name
    : (department.name?.[lang] || department.name?.en || '');

  const description = typeof department.description === 'string'
    ? department.description
    : (department.description?.[lang] || department.description?.en || '');

  return (
    <Link
      to={`/doctors?dept=${department.id}`}
      className={`group block p-6 rounded-2xl border ${colors.border} ${colors.bg}
                  hover:shadow-lg hover:-translate-y-1 transition-all duration-300`}
    >
      {/* Icon */}
      <div className={`w-12 h-12 rounded-xl ${colors.icon} flex items-center justify-center mb-4`}>
        <Icon className="w-6 h-6" />
      </div>

      {/* Name + Description */}
      <h3 className="text-base font-bold text-gray-900 mb-1 group-hover:text-teal-700 transition-colors">
        {name}
      </h3>
      <p className="text-sm text-gray-500 leading-relaxed mb-4">
        {description}
      </p>

      {/* Footer */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-gray-400 bg-white px-2 py-1 rounded-full border border-gray-100">
          {t('departments.doctorsCount', { count: department.doctorCount })}
        </span>
        <span className="flex items-center gap-1 text-xs font-semibold text-teal-600
                         group-hover:gap-2 transition-all">
          {t('departments.viewDoctors')}
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </Link>
  );
}
