import i18n from '../i18n';

// The API sends calendar days as ISO timestamps ("2026-11-01T00:00:00.000Z"); charts show them as "Nov 1" in the UI language.
const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;
export function fmtChartDate(v) {
  if (typeof v !== 'string' || !ISO_DAY.test(v)) return v;
  return new Date(`${v.slice(0, 10)}T00:00:00Z`).toLocaleDateString(i18n.language?.slice(0, 2) || 'en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
