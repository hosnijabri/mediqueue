/** KPI card shared by the dashboard pages: one neutral surface, a small tinted icon, a large number. */
const TONES = {
  primary: 'bg-[var(--cp-primary-soft)] text-[var(--cp-primary-text)]',
  ok: 'bg-[color-mix(in_srgb,var(--ok)_14%,transparent)] text-[var(--ok-text)]',
  warn: 'bg-[color-mix(in_srgb,var(--warn)_15%,transparent)] text-[var(--warn-text)]',
  err: 'bg-[color-mix(in_srgb,var(--err)_13%,transparent)] text-[var(--err-text)]',
  info: 'bg-[color-mix(in_srgb,var(--info)_13%,transparent)] text-[var(--info-text)]',
};

export default function StatCard({ label, value, icon: Icon, tone = 'primary', sub }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-5">
      <div className="flex items-center justify-between mb-4">
        <p className="text-[13px] font-medium text-gray-500">{label}</p>
        {Icon && <span className={`w-8 h-8 rounded-lg inline-flex items-center justify-center ${TONES[tone] || TONES.primary}`}><Icon className="w-4 h-4" aria-hidden="true" /></span>}
      </div>
      <p className="text-3xl font-semibold tracking-tight text-gray-900 tabular-nums">{value ?? '—'}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  );
}
