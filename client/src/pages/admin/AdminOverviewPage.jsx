/**
 * Admin Overview Page — dashboard with real PostgreSQL statistics.
 * Route: /admin
 */

import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid,
} from 'recharts';
import {
  Users, Stethoscope, Building2, UserCog, UserPlus, UserCheck, Hourglass, MessagesSquare, CircleCheck, CircleX, Plus, BarChart3, AlertCircle,
} from 'lucide-react';
import api from '../../config/apiClient';
import { useSocket } from '../../context/SocketContext';
import StatCard from '../../components/admin/StatCard';

import { T } from '../../i18n/adminDict';
// Chart colours are theme tokens (index.css), so charts follow light/dark automatically.
const C = ['var(--cp-c1)', 'var(--cp-c2)', 'var(--cp-c3)', 'var(--cp-c4)', 'var(--cp-c5)', 'var(--cp-c6)'];
const CHART_H = 240;

const PERIODS = [
  { key: 'today', label: 'Today' },
  { key: '7d',   label: '7 Days' },
  { key: '30d',  label: '30 Days' },
  { key: '12mo', label: '12 Months' },
];

/* ─── helpers ──────────────────────────────────────────────────────────────── */
// The API sends calendar days as ISO timestamps ("2026-11-01T00:00:00.000Z"): show them as "Nov 1".
const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;
function fmtDate(v, lang = 'en') {
  if (typeof v !== 'string' || !ISO_DAY.test(v)) return v;
  return new Date(`${v.slice(0, 10)}T00:00:00Z`).toLocaleDateString(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/* ─── chart tooltip ────────────────────────────────────────────────────────── */
function ChartTooltip({ active, payload, label, lang }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-200 shadow-sm rounded-lg px-3 py-2 text-xs">
      <p className="text-gray-500 mb-1">{fmtDate(label, lang)}</p>
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2 text-gray-900">
          <span className="w-2 h-2 rounded-sm" style={{ background: p.color || p.payload?.fill }} />
          <span className="text-gray-500">{p.name}</span>
          <span className="font-semibold tabular-nums ms-auto ps-3">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

/* ─── today's activity tile: neutral surface, status shown by icon + label + colour ─── */
const TILE_TONES = {
  info: 'text-[var(--info-text)]', ok: 'text-[var(--ok-text)]', warn: 'text-[var(--warn-text)]', err: 'text-[var(--err-text)]', primary: 'text-[var(--cp-primary-text)]',
};
function MetricTile({ label, value, icon: Icon, tone, highlight }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm" style={highlight ? { borderColor: 'color-mix(in srgb, var(--warn) 55%, transparent)' } : undefined}>
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-500">
        <Icon className={`w-4 h-4 ${TILE_TONES[tone]}`} aria-hidden="true" />
        <span className="truncate">{label}</span>
        {highlight && <span className="ms-auto w-1.5 h-1.5 rounded-full bg-[var(--warn)] animate-pulse" aria-hidden="true" />}
      </div>
      <p className="mt-2 text-2xl font-semibold text-gray-900 tabular-nums">{value ?? '—'}</p>
    </div>
  );
}

/* ─── chart card + states ──────────────────────────────────────────────────── */
function ChartCard({ title, subtitle, children }) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function ChartEmpty() {
  return (
    <div style={{ height: CHART_H }} className="flex flex-col items-center justify-center text-gray-400">
      <BarChart3 className="w-8 h-8 mb-2" aria-hidden="true" />
      <p className="text-sm">{T("No data for this period")}</p>
    </div>
  );
}

function Skeleton({ className }) {
  return <div className={`animate-pulse bg-gray-100 rounded-xl ${className}`} />;
}
function LoadingSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-[116px]" />)}</div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-[330px]" />)}</div>
    </div>
  );
}

function PieLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent }) {
  if (percent < 0.08) return null;
  const r = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + r * Math.cos((-midAngle * Math.PI) / 180);
  const y = cy + r * Math.sin((-midAngle * Math.PI) / 180);
  return <text x={x} y={y} fill="var(--cp-on-primary)" textAnchor="middle" dominantBaseline="central" style={{ fontSize: 11, fontWeight: 600 }}>{(percent * 100).toFixed(0)}%</text>;
}

const axis = { tick: { fontSize: 11 }, axisLine: false, tickLine: false };

/* ═══════════════════════════════════════════════════════════════════════════ */
export default function AdminOverviewPage() {
  const { socket } = useSocket() || {};
  const { i18n } = useTranslation();
  const lang = i18n.language?.slice(0, 2) || 'en';
  const [dashboard, setDashboard] = useState(null);
  const [stats, setStats]         = useState(null);
  const [period, setPeriod]       = useState('7d');
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [now] = useState(() => new Date());
  const today = now.toLocaleDateString(lang, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.get('/api/admin/dashboard'),
      api.get(`/api/admin/statistics?period=${period}`),
    ])
      .then(([d, s]) => { setDashboard(d.data.data); setStats(s.data.data); setError(''); })
      .catch(() => setError('Failed to load dashboard data.'))
      .finally(() => setLoading(false));
  }, [period]);

  useEffect(() => { load(); }, [load]);

  // Real-time refresh: re-fetch dashboard stats on any queue event (debounced to batch rapid events).
  useEffect(() => {
    if (!socket) return;
    let timer = null;
    const scheduleRefresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        api.get('/api/admin/dashboard').then((r) => { if (r.data.success) setDashboard(r.data.data); }).catch(() => {});
      }, 1500);
    };
    const events = ['queue:updated', 'queue_updated', 'reservation:created', 'reservation_created', 'queue:patient_checked_in', 'consultation:completed'];
    events.forEach((e) => socket.on(e, scheduleRefresh));
    return () => { clearTimeout(timer); events.forEach((e) => socket.off(e, scheduleRefresh)); };
  }, [socket]);

  const d = dashboard;
  const s = stats;
  const tip = <ChartTooltip lang={lang} />;
  const dateTick = (v) => fmtDate(v, lang);

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{T("Dashboard Overview")}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{today}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-gray-100 rounded-lg p-0.5" role="group" aria-label={T("Period")}>
            {PERIODS.map((p) => (
              <button key={p.key} type="button" onClick={() => setPeriod(p.key)} aria-pressed={period === p.key}
                className={`px-3 h-8 rounded-md text-[13px] font-medium ${period === p.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
                {T(p.label)}
              </button>
            ))}
          </div>
          <Link to="/admin/doctors" className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-teal-600 text-[13px] font-medium">
            <Plus className="w-4 h-4" aria-hidden="true" />{T("Add Doctor")}
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />{error}
          <button type="button" onClick={load} className="ms-auto underline font-medium">{T("Retry")}</button>
        </div>
      )}

      {loading ? <LoadingSkeleton /> : (
        <>
          {/* ── Totals ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label={T("Total Patients")} value={d?.totalPatients} icon={Users} />
            <StatCard label={T("Active Doctors")} value={d?.totalDoctors} icon={Stethoscope} />
            <StatCard label={T("Departments")} value={d?.totalDepartments} icon={Building2} />
            <StatCard label={T("Receptionists")} value={d?.totalReceptionists} icon={UserCog} />
          </div>

          {/* ── Today's queue ── */}
          <section>
            <h2 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-3">{T("Today's Activity")}</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
              <MetricTile label={T("New Patients")} value={d?.patientsToday} icon={UserPlus} tone="primary" />
              <MetricTile label={T("Checked In")} value={d?.checkedInToday} icon={UserCheck} tone="ok" />
              <MetricTile label={T("Waiting Now")} value={d?.waitingNow} icon={Hourglass} tone="warn" highlight={d?.waitingNow > 0} />
              <MetricTile label={T("In Consultation")} value={d?.inConsultationNow} icon={MessagesSquare} tone="info" />
              <MetricTile label={T("Completed")} value={d?.completedToday} icon={CircleCheck} tone="ok" />
              <MetricTile label={T("Cancelled")} value={d?.cancelledToday} icon={CircleX} tone="err" />
            </div>
          </section>

          {/* ── Charts ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title={T("Patient Registrations")} subtitle={T("New patient accounts per day")}>
              {s?.patientRegistrations?.length > 0 ? (
                <ResponsiveContainer width="100%" height={CHART_H}>
                  <AreaChart data={s.patientRegistrations} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gReg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--cp-c1)" stopOpacity={0.22} /><stop offset="100%" stopColor="var(--cp-c1)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="date" tickFormatter={dateTick} minTickGap={24} {...axis} />
                    <YAxis allowDecimals={false} {...axis} />
                    <Tooltip content={tip} />
                    <Area type="monotone" dataKey="count" name={T("Patients")} stroke="var(--cp-c1)" strokeWidth={2} fill="url(#gReg)" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : <ChartEmpty />}
            </ChartCard>

            <ChartCard title={T("Patients by Department")} subtitle={T("Patients seen in the selected period; a patient seen in two departments is counted in both")}>
              {s?.patientsByDept?.some((r) => r.count > 0) ? (
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width="50%" height={CHART_H}>
                    <PieChart>
                      <Pie data={s.patientsByDept.filter((r) => r.count > 0)} dataKey="count" nameKey="department" cx="50%" cy="50%" innerRadius="58%" outerRadius="92%" paddingAngle={2} labelLine={false} label={<PieLabel />} stroke="none">
                        {s.patientsByDept.filter((r) => r.count > 0).map((_, i) => <Cell key={i} fill={C[i % C.length]} />)}
                      </Pie>
                      <Tooltip content={tip} />
                    </PieChart>
                  </ResponsiveContainer>
                  <ul className="flex-1 space-y-2 min-w-0">
                    {s.patientsByDept.filter((r) => r.count > 0).slice(0, 6).map((row, i) => (
                      <li key={row.department} className="flex items-center gap-2 text-xs">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: C[i % C.length] }} />
                        <span className="truncate text-gray-500">{row.department}</span>
                        <span className="ms-auto font-semibold text-gray-900 tabular-nums">{row.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : <ChartEmpty />}
            </ChartCard>

            <ChartCard title={T("Daily Queue Activity")} subtitle={T("Tickets created per day, and how many were completed or cancelled")}>
              {s?.dailyQueue?.length > 0 ? (
                <ResponsiveContainer width="100%" height={CHART_H}>
                  <AreaChart data={s.dailyQueue} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="date" tickFormatter={dateTick} minTickGap={24} {...axis} />
                    <YAxis allowDecimals={false} {...axis} />
                    <Tooltip content={tip} />
                    <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Area type="monotone" dataKey="total" name={T("Total")} stroke="var(--cp-c2)" strokeWidth={2} fill="none" dot={false} />
                    <Area type="monotone" dataKey="completed" name={T("Completed")} stroke="var(--cp-c1)" strokeWidth={2} fill="none" dot={false} />
                    <Area type="monotone" dataKey="cancelled" name={T("Cancelled")} stroke="var(--err)" strokeWidth={1.5} strokeDasharray="4 3" fill="none" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : <ChartEmpty />}
            </ChartCard>

            <ChartCard title={T("Top Doctors by Consultations")} subtitle={T("Most active doctors in the selected period")}>
              {s?.doctorStats?.some((r) => r.consultations > 0) ? (
                <ResponsiveContainer width="100%" height={CHART_H}>
                  <BarChart data={s.doctorStats} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid horizontal={false} />
                    <XAxis type="number" allowDecimals={false} {...axis} />
                    <YAxis type="category" dataKey="doctor" width={120} {...axis} />
                    <Tooltip content={tip} cursor={{ fill: 'var(--cp-elev)' }} />
                    <Bar dataKey="consultations" name={T("Consultations")} fill="var(--cp-c1)" radius={[0, 4, 4, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <ChartEmpty />}
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}
