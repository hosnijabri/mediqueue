import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { LANGUAGES, setLanguage } from '../../i18n';

/** English / Français / العربية — remembered per device and, when signed in or linked, per account / patient. */
export default function LanguageSwitcher({ className = '' }) {
  const { t, i18n } = useTranslation();
  return (
    <label className={`inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-600 ${className}`}>
      <Globe className="h-4 w-4 shrink-0" aria-hidden />
      <span className="sr-only">{t('common.language')}</span>
      <select value={i18n.language?.slice(0, 2)} onChange={(e) => setLanguage(e.target.value)} className="bg-transparent outline-none cursor-pointer">
        {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );
}
