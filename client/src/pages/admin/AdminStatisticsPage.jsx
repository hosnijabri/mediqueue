/**
 * Admin Statistics Page — Full analytics with modern charts.
 * Route: /admin/statistics
 */

import { useEffect, useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid, Legend,
} from 'recharts';
import api from '../../config/apiClient';

import { T } from '../../i18n/adminDict';
import { fmtChartDate } from '../../utils/dates';
const COLORS = ['var(--cp-c1)', 'var(--cp-c2)', 'var(--cp-c4)', 'var(--cp-c3)', 'var(--err)', 'var(--cp-c1)', 'var(--cp-c5)'];

const PERIODS = [
  { key: 'today', label: 'Today' },
  { key: '7d',   label: 'Last 7 Days' },
  { key: '30d',  label: 'Last 30 Days' },
  { key: '12mo', label: 'Last 12 Months' },
];

/* ─── Status colour map ────────────────────────────────────────────────────── */
const STATUS_COLOR = {
  WAITING:         'var(--warn)',
  CALLED:          'var(--info)',
  IN_CONSULTATION: 'var(--cp-c4)',
  COMPLETED:       'var(--ok)',
  CANCELLED:       'var(--err)',
};

/* ─── Tooltip ──────────────────────────────────────────────────────────────── */
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-100 shadow-lg rounded-xl px-3 py-2 text-xs">
      {label && <p className="text-gray-400 mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color || p.fill }} className="font-semibold">
          {p.name}: {p.value}
        </p>
      ))}
    </div>
  );
}

/* ─── Chart card wrapper ───────────────────────────────────────────────────── */
function ChartCard({ title, subtitle, badge, children, className = '' }) {
  return (
    <div className={`bg-white rounded-2xl border border-gray-100 shadow-sm p-6 ${className}`}>
      <div className="flex items-start justify-between mb-5">
        <div>
          <h2 className="text-sm font-semibold text-gray-800">{title}</h2>
          {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
        {badge && (
          <span className="text-xs bg-teal-50 text-teal-700 font-semibold px-2 py-0.5 rounded-full">{badge}</span>
        )}
      </div>
      {children}
    </div>
  );
}

/* ─── Empty ────────────────────────────────────────────────────────────────── */
function Empty({ h = 260 }) {
  return (
    <div style={{ height: h }} className="flex flex-col items-center justify-center text-gray-200">
      <svg className="w-12 h-12 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
          d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
      </svg>
      <p className="text-sm text-gray-300">{T("No data for this period")}</p>
    </div>
  );
}

/* ─── Skeleton ─────────────────────────────────────────────────────────────── */
function CardSkeleton({ h = 320 }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 animate-pulse">
      <div className="h-4 w-40 bg-gray-100 rounded mb-2" />
      <div className="h-3 w-28 bg-gray-50 rounded mb-6" />
      <div className="bg-gray-50 rounded-xl" style={{ height: h - 80 }} />
    </div>
  );
}

/* ─── Summary numbers row ──────────────────────────────────────────────────── */
function SummaryBar({ s }) {
  if (!s) return null;

  const totalReg  = s.patientRegistrations?.reduce((a, r) => a + (r.count || 0), 0) ?? 0;
  const totalQ    = s.dailyQueue?.reduce((a, r) => a + (r.total || 0), 0) ?? 0;
  const completed = s.dailyQueue?.reduce((a, r) => a + (r.completed || 0), 0) ?? 0;
  const cancelled = s.dailyQueue?.reduce((a, r) => a + (r.cancelled || 0), 0) ?? 0;
  const rate      = totalQ > 0 ? Math.round((completed / totalQ) * 100) : 0;

  const tiles = [
    { label: 'Total Registrations', value: totalReg,  icon: '🧑',  color: 'text-teal-600' },
    { label: 'Queue Tickets',       value: totalQ,    icon: '🎫',  color: 'text-sky-600' },
    { label: 'Completed',           value: completed, icon: '✅',  color: 'text-emerald-600' },
    { label: 'Cancelled',           value: cancelled, icon: '✖️',  color: 'text-red-500' },
    { label: 'Completion Rate',     value: `${rate}%`, icon: '📈', color: 'text-violet-600' },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {tiles.map((t, i) => (
        <div key={i} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
          <div className="text-2xl mb-1">{t.icon}</div>
          <p className={`text-xl font-extrabold ${t.color}`}>{t.value}</p>
          <p className="text-xs text-gray-400 mt-0.5">{T(t.label)}</p>
        </div>
      ))}
    </div>
  );
}

/* ─── Pie label (inline %) ─────────────────────────────────────────────────── */
function PieLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent }) {
  if (percent < 0.06) return null;
  const R = Math.PI / 180;
  const r = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + r * Math.cos(-midAngle * R);
  const y = cy + r * Math.sin(-midAngle * R);
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central"
      style={{ fontSize: 10, fontWeight: 700 }}>
      {(percent * 100).toFixed(0)}%
    </text>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════ */
export default function AdminStatisticsPage() {
  const [period,  setPeriod]  = useState('30d');
  const [stats,   setStats]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    api.get(`/api/admin/statistics?period=${period}`)
      .then(r => setStats(r.data.data))
      .catch(() => setError('Failed to load statistics.'))
      .finally(() => setLoading(false));
  }, [period]);

  const s = stats;

  /* status bar colours for ticket breakdown */
  const ticketData = (s?.ticketsByStatus ?? []).map((row, i) => ({
    ...row,
    fill: STATUS_COLOR[row.status] ?? COLORS[i % COLORS.length],
  }));

  return (
    <div className="space-y-6 pb-8">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">{T("Statistics & Analytics")}</h1>
          <p className="text-sm text-gray-400 mt-0.5">{T("Hospital performance data from PostgreSQL")}</p>
        </div>

        {/* Period tabs */}
        <div className="flex bg-gray-100 rounded-xl p-1 gap-0.5 self-start sm:self-auto">
          {PERIODS.map(p => (
            <button key={p.key} onClick={() => setPeriod(p.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 ${
                period === p.key
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}>
              {T(p.label)}
            </button>
          ))}
        </div>
      </div>

      {/* ── Error ── */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {/* ── Summary bar ── */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-100 h-24 animate-pulse" />
          ))}
        </div>
      ) : <SummaryBar s={s} />}

      {/* ── Charts ── */}
      {loading ? (
        <div className="space-y-5">
          <CardSkeleton h={320} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {[...Array(4)].map((_, i) => <CardSkeleton key={i} h={300} />)}
          </div>
        </div>
      ) : (
        <div className="space-y-5">

          {/* Patient Registrations — wide area chart */}
          <ChartCard
            title={T("Patient Registrations Over Time")}
            subtitle={T("Number of new patients registered per day")}
            badge={s?.patientRegistrations?.length ? `${s.patientRegistrations.length} data points` : undefined}
          >
            {s?.patientRegistrations?.length > 0 ? (
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={s.patientRegistrations} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="statGradTeal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="var(--cp-c1)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--cp-c1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid  vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--cp-secondary)' }} tickFormatter={fmtChartDate}
                    axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--cp-secondary)' }} allowDecimals={false} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="count" name={T("Patients")} stroke="var(--cp-c1)" strokeWidth={2.5}
                    fill="url(#statGradTeal)" dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <Empty />}
          </ChartCard>

          {/* 2-column grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

            {/* Department donut */}
            <ChartCard title={T("Patients by Department")} subtitle={T("Distribution across departments")}>
              {s?.patientsByDept?.length > 0 ? (
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width="55%" height={250}>
                    <PieChart>
                      <Pie data={s.patientsByDept} dataKey="count" nameKey="department"
                        cx="50%" cy="50%" innerRadius={60} outerRadius={90}
                        labelLine={false} label={<PieLabel />}>
                        {s.patientsByDept.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="none" />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  {/* Legend */}
                  <div className="flex-1 space-y-2 min-w-0">
                    {s.patientsByDept.slice(0, 7).map((row, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                        <span className="truncate text-gray-600">{row.department}</span>
                        <span className="ms-auto font-semibold text-gray-800">{row.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : <Empty />}
            </ChartCard>

            {/* Ticket status breakdown */}
            <ChartCard title={T("Queue Ticket Status Breakdown")} subtitle={T("Tickets by final status")}>
              {ticketData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={ticketData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid  vertical={false} />
                    <XAxis dataKey="status" tick={{ fontSize: 10, fill: 'var(--cp-secondary)' }} axisLine={false} tickLine={false}
                      tickFormatter={v => v.replace('_', ' ')} />
                    <YAxis tick={{ fontSize: 10, fill: 'var(--cp-secondary)' }} allowDecimals={false} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="count" name={T("Tickets")} radius={[6, 6, 0, 0]} maxBarSize={48}>
                      {ticketData.map((row, i) => (
                        <Cell key={i} fill={row.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : <Empty />}
            </ChartCard>

            {/* Daily queue lines */}
            <ChartCard title={T("Daily Queue Activity")} subtitle={T("Total, completed & cancelled tickets per day")}>
              {s?.dailyQueue?.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <AreaChart data={s.dailyQueue} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="sgBlue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="var(--cp-c2)" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="var(--cp-c2)" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="sgGreen" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="var(--cp-c1)" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="var(--cp-c1)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid  vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--cp-secondary)' }} tickFormatter={fmtChartDate}
                      axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: 'var(--cp-secondary)' }} allowDecimals={false} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                    <Area type="monotone" dataKey="total"     name={T("Total")}     stroke="var(--cp-c2)" strokeWidth={2}   fill="url(#sgBlue)"  dot={false} />
                    <Area type="monotone" dataKey="completed" name={T("Completed")} stroke="var(--cp-c1)" strokeWidth={2}   fill="url(#sgGreen)" dot={false} />
                    <Area type="monotone" dataKey="cancelled" name={T("Cancelled")} stroke="var(--err)" strokeWidth={1.5} fill="none"          dot={false} strokeDasharray="4 3" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : <Empty />}
            </ChartCard>

            {/* Doctor ranking */}
            <ChartCard title={T("Top Doctors by Consultations")} subtitle={T("Most active doctors in selected period")}>
              {s?.doctorStats?.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={s.doctorStats} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                    <CartesianGrid  horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: 'var(--cp-secondary)' }} allowDecimals={false}
                      axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="doctor" width={110}
                      tick={{ fontSize: 10, fill: 'var(--cp-secondary)' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="consultations" name={T("Consultations")} radius={[0, 6, 6, 0]} maxBarSize={20}>
                      {s.doctorStats.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : <Empty />}
            </ChartCard>

          </div>
        </div>
      )}
    </div>
  );
}
