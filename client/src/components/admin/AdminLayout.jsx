/**
 * Dashboard shell: grouped sidebar (collapsible on desktop, drawer on mobile) + compact top bar.
 * Used by the admin panel and by the doctor pages; the menu follows the user's role. Theme tokens: `.cp` in index.css.
 */
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard, Building2, Stethoscope, Users, UserCog, BarChart3, CalendarClock, CalendarDays, Star, ScrollText,
  ClipboardList, MessageSquare, Home, LogOut, Menu, X, Sun, Moon, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import LanguageSwitcher from '../common/LanguageSwitcher';
import GlobalSearch from './GlobalSearch';
import NotificationBell from './NotificationBell';

const ADMIN_NAV = [
  { group: 'adminNav.main', items: [
    { to: '/admin', key: 'admin.overview', icon: LayoutDashboard, end: true },
    { to: '/admin/departments', key: 'admin.departments', icon: Building2 },
    { to: '/admin/doctors', key: 'admin.doctors', icon: Stethoscope },
    { to: '/admin/patients', key: 'admin.patients', icon: Users },
  ] },
  { group: 'adminNav.management', items: [
    { to: '/admin/staff', key: 'admin.staff', icon: UserCog },
    { to: '/admin/operations', key: 'admin.operations', icon: CalendarClock },
    { to: '/admin/calendar', key: 'admin.calendar', icon: CalendarDays },
  ] },
  { group: 'adminNav.system', items: [
    { to: '/admin/statistics', key: 'admin.statistics', icon: BarChart3 },
    { to: '/admin/feedback', key: 'admin.feedback', icon: Star },
    { to: '/admin/logs', key: 'admin.logs', icon: ScrollText },
  ] },
];
const DOCTOR_NAV = [{ group: null, items: [
  { to: '/doctor/consultations', key: 'nav.myConsultations', icon: ClipboardList },
  { to: '/doctor/calendar', key: 'nav.mySchedule', icon: CalendarDays },
  { to: '/doctor/communication', key: 'nav.connect', icon: MessageSquare },
] }];

const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(() => (read('mediqueue_theme', 'light') === 'dark' ? 'dark' : 'light'));
  const [slim, setSlim] = useState(() => read('mediqueue_sidebar', '') === 'slim');
  useEffect(() => write('mediqueue_theme', theme), [theme]);
  useEffect(() => write('mediqueue_sidebar', slim ? 'slim' : ''), [slim]);
  const groups = user?.role === 'ADMIN' ? ADMIN_NAV : DOCTOR_NAV;

  const rowPad = slim ? 'lg:justify-center lg:px-0 px-3' : 'px-3';
  const linkClass = ({ isActive }) =>
    `group flex items-center gap-3 h-9 rounded-lg text-sm font-medium ${rowPad} ${
      isActive ? 'bg-[var(--cp-primary-soft)] text-[var(--cp-primary-text)]' : 'text-[var(--cp-secondary)] hover:bg-[var(--cp-elev)] hover:text-[var(--cp-text)]'}`;
  const iconBtn = 'w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--cp-line)] bg-[var(--cp-card)] text-[var(--cp-secondary)] hover:text-[var(--cp-text)] hover:bg-[var(--cp-elev)]';
  const hideWhenSlim = slim ? 'lg:hidden' : '';

  return (
    <div className="cp flex h-screen overflow-hidden" data-theme={theme}>
      {open && <div className="fixed inset-0 bg-black/50 z-20 lg:hidden" onClick={() => setOpen(false)} />}

      <aside className={`fixed lg:static inset-y-0 start-0 z-30 ${slim ? 'lg:w-[68px]' : 'lg:w-60'} w-64 bg-[var(--cp-side)] border-e border-[var(--cp-line)] flex flex-col transition-[transform,width] duration-200
        ${open ? 'translate-x-0' : 'max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full'}`}>
        <div className={`h-14 flex items-center gap-2.5 px-4 border-b border-[var(--cp-line)] ${slim ? 'lg:justify-center lg:px-0' : ''}`}>
          <Link to="/" title="MediQueue" className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[var(--cp-primary)] text-[var(--cp-on-primary)] inline-flex items-center justify-center shrink-0"><Stethoscope className="w-[18px] h-[18px]" aria-hidden="true" /></span>
            <span className={`text-[17px] font-bold tracking-tight text-[var(--cp-text)] ${hideWhenSlim}`}>Medi<span className="text-[var(--cp-primary-text)]">Queue</span></span>
          </Link>
          <button type="button" className="ms-auto lg:hidden p-1 text-[var(--cp-secondary)]" onClick={() => setOpen(false)} aria-label="Close menu"><X className="w-5 h-5" /></button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Main">
          {groups.map(({ group, items }, gi) => (
            <div key={gi} className={gi ? 'mt-5' : ''}>
              {group && <p className={`px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cp-muted)] ${hideWhenSlim}`}>{t(group)}</p>}
              {group && slim && gi > 0 && <div className="hidden lg:block mx-2 mb-2 border-t border-[var(--cp-line)]" />}
              <div className="space-y-0.5">
                {items.map(({ to, key, icon: Icon, end }) => (
                  <NavLink key={to} to={to} end={end} className={linkClass} onClick={() => setOpen(false)} title={slim ? t(key) : undefined}>
                    <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                    <span className={`truncate ${hideWhenSlim}`}>{t(key)}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 space-y-0.5 border-t border-[var(--cp-line)]">
          <Link to="/" title={slim ? t('admin.backToSite') : undefined} className={`flex items-center gap-3 h-9 rounded-lg text-sm text-[var(--cp-secondary)] hover:bg-[var(--cp-elev)] hover:text-[var(--cp-text)] ${rowPad}`}>
            <Home className="w-[18px] h-[18px] shrink-0" aria-hidden="true" /><span className={hideWhenSlim}>{t('admin.backToSite')}</span>
          </Link>
          <button type="button" title={slim ? t('admin.signOut') : undefined} onClick={() => { logout(); navigate('/login'); }}
            className={`w-full flex items-center gap-3 h-9 rounded-lg text-sm text-[var(--err-text)] hover:bg-[color-mix(in_srgb,var(--err)_12%,transparent)] ${rowPad}`}>
            <LogOut className="w-[18px] h-[18px] shrink-0" aria-hidden="true" /><span className={hideWhenSlim}>{t('admin.signOut')}</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 shrink-0 flex items-center px-4 lg:px-6 gap-2 border-b border-[var(--cp-line)] bg-[var(--cp-side)]">
          <button type="button" className={`${iconBtn} lg:hidden`} onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="w-[18px] h-[18px]" /></button>
          <button type="button" className={`${iconBtn} max-lg:hidden`} onClick={() => setSlim(!slim)} aria-label={t(slim ? 'adminNav.expand' : 'adminNav.collapse')} title={t(slim ? 'adminNav.expand' : 'adminNav.collapse')}>
            {slim ? <PanelLeftOpen className="w-[18px] h-[18px] rtl:scale-x-[-1]" /> : <PanelLeftClose className="w-[18px] h-[18px] rtl:scale-x-[-1]" />}
          </button>
          {user?.role === 'ADMIN' && <GlobalSearch />}
          <div className="flex-1" />
          {user?.role && <NotificationBell endpoint={user.role === 'ADMIN' ? '/api/admin/notifications' : '/api/clinical/doctor/notifications'} />}
          <button type="button" className={iconBtn} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={t(theme === 'dark' ? 'adminNav.light' : 'adminNav.dark')} title={t(theme === 'dark' ? 'adminNav.light' : 'adminNav.dark')}>
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <LanguageSwitcher />
          <div className="flex items-center gap-2.5 ps-1.5 pe-3 h-9 rounded-lg border border-[var(--cp-line)] bg-[var(--cp-card)]">
            <span className="w-6 h-6 rounded-md bg-[var(--cp-primary)] text-[var(--cp-on-primary)] inline-flex items-center justify-center text-xs font-semibold">{user?.fullName?.charAt(0) || 'A'}</span>
            <span className="hidden sm:block text-[13px] font-medium text-[var(--cp-text)] truncate max-w-[9rem]">{user?.fullName}</span>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto px-4 lg:px-6 py-6"><div className="max-w-[1400px] mx-auto"><Outlet key={i18n.language} /></div></main>
      </div>
    </div>
  );
}
