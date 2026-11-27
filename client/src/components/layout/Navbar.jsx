import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../common/LanguageSwitcher';
import { useAuth } from '../../context/AuthContext';
import {
  Menu, X, Globe, ChevronDown,
  Stethoscope, User, LogOut, LayoutDashboard, Ticket, Pill,
  MessageSquare, Shield
} from 'lucide-react';
import clsx from 'clsx';

import { T } from '../../i18n/adminDict';
// ─────────────────────────────────────────────────────────────────────────────
// Navbar Component
//
// Responsibilities:
//  1. Show the MediQueue logo and main navigation links
//  2. Highlight the active page (using NavLink)
//  3. Show login/profile button based on auth state
//  4. Language switcher (EN ↔ AR) — switches layout to RTL for Arabic
//  5. Collapse into a hamburger menu on mobile
//  6. Become solid white when scrolled down (transparent on top of hero)
// ─────────────────────────────────────────────────────────────────────────────

export default function Navbar() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  // State
  const [isMenuOpen,    setIsMenuOpen]    = useState(false);
  const [isScrolled,    setIsScrolled]    = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Real Authentication state from PostgreSQL + JWT
  const { user, logout } = useAuth();

  // Detect scroll — add shadow/background when user scrolls down
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close menus when clicking outside
  useEffect(() => {
    const close = () => { setIsProfileOpen(false); setIsMenuOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  // Nav links — used for both desktop and mobile
  const navLinks = [
    { to: '/',            label: t('nav.home')        },
    { to: '/departments', label: t('nav.departments') },
    { to: '/doctors',     label: t('nav.doctors')     },
    { to: '/queue',       label: t('nav.myQueue')     },
  ];

  return (
    <nav
      className={clsx(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        isScrolled
          ? 'bg-white shadow-md border-b border-gray-100'
          : 'bg-white/95 backdrop-blur-sm'
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">

          {/* ── Logo ───────────────────────────────────────────── */}
          <Link
            to="/"
            className="flex items-center gap-2 group"
            onClick={() => setIsMenuOpen(false)}
          >
            <div className="w-9 h-9 bg-teal-600 rounded-xl flex items-center justify-center
                            shadow-lg group-hover:bg-teal-700 transition-colors">
              <Stethoscope className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-gray-900">
              Medi<span className="text-teal-600">Queue</span>
            </span>
          </Link>

          {/* ── Desktop Navigation Links ────────────────────────── */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  clsx(
                    'px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-teal-50 text-teal-700 font-semibold'
                      : 'text-gray-600 hover:text-teal-600 hover:bg-gray-50'
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>

          {/* ── Right Side: Language + Auth ─────────────────────── */}
          <div className="hidden md:flex items-center gap-3">

            <LanguageSwitcher />

            {/* Auth: show profile dropdown OR login/register buttons */}
            {user ? (
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => setIsProfileOpen(!isProfileOpen)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg
                             bg-teal-50 hover:bg-teal-100 transition-colors"
                >
                  <div className="w-7 h-7 bg-teal-600 rounded-full flex items-center
                                  justify-center text-white text-xs font-bold">
                    {user.fullName ? user.fullName[0].toUpperCase() : 'U'}
                  </div>
                  <span className="text-sm font-medium text-teal-800">{user.fullName}</span>
                  <ChevronDown className="w-4 h-4 text-teal-600" />
                </button>

                {/* Dropdown */}
                {isProfileOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg
                                  border border-gray-100 py-1 animate-fade-in-up">
                    <div className="px-4 py-2 border-b border-gray-100">
                      <p className="text-xs text-gray-500 font-medium">Signed in as</p>
                      <p className="text-xs font-semibold text-gray-800 truncate">{user.email}</p>
                      <span className="inline-block mt-1 text-[10px] bg-teal-100 text-teal-800 font-bold px-1.5 py-0.5 rounded">
                        {user.role}
                      </span>
                    </div>
                    <Link to="/queue"
                      className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
                      <Ticket className="w-4 h-4" /> {t('nav.myQueue')}
                    </Link>
                    {user.role === 'PATIENT' && (
                      <Link to="/my-prescriptions"
                        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
                        <Pill className="w-4 h-4" /> {T('My prescriptions')}
                      </Link>
                    )}
                    {user.role === 'ADMIN' && (
                      <Link to="/admin"
                        className="flex items-center gap-2 px-4 py-2 text-sm text-teal-700 font-medium hover:bg-teal-50">
                        <Shield className="w-4 h-4 text-teal-600" /> Admin Dashboard
                      </Link>
                    )}
                    {(user.role === 'DOCTOR' || user.role === 'ADMIN') && (
                      <Link to="/doctor/communication"
                        className="flex items-center gap-2 px-4 py-2 text-sm text-blue-700 font-medium hover:bg-blue-50">
                        <MessageSquare className="w-4 h-4 text-blue-600" /> {t('nav.connect')}
                      </Link>
                    )}
                    {user.role === 'DOCTOR' && (
                      <Link to="/doctor/calendar"
                        className="flex items-center gap-2 px-4 py-2 text-sm text-teal-700 font-medium hover:bg-teal-50">
                        📅 {t('nav.mySchedule')}
                      </Link>
                    )}
                    {user.role === 'DOCTOR' && (
                      <Link to="/doctor/consultations"
                        className="flex items-center gap-2 px-4 py-2 text-sm text-teal-700 font-medium hover:bg-teal-50">
                        🩺 {t('nav.myConsultations')}
                      </Link>
                    )}
                    <hr className="my-1 border-gray-100" />
                    <button
                      onClick={logout}
                      className="flex items-center gap-2 w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50">
                      <LogOut className="w-4 h-4" /> {t('nav.logout')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-medium text-teal-700 hover:text-teal-800
                             hover:bg-teal-50 rounded-lg transition-colors"
                >
                  {t('nav.login')}
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-600
                             hover:bg-teal-700 rounded-lg shadow-sm transition-colors"
                >
                  {t('nav.register')}
                </Link>
              </div>
            )}
          </div>

          {/* ── Mobile: Language + Hamburger ────────────────────── */}
          <div className="flex md:hidden items-center gap-2">
            <LanguageSwitcher />
            <button
              onClick={(e) => { e.stopPropagation(); setIsMenuOpen(!isMenuOpen); }}
              className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors"
            >
              {isMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

        </div>
      </div>

      {/* ── Mobile Menu ──────────────────────────────────────────── */}
      {isMenuOpen && (
        <div
          className="md:hidden bg-white border-t border-gray-100 shadow-lg"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-4 py-3 space-y-1">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                onClick={() => setIsMenuOpen(false)}
                className={({ isActive }) =>
                  clsx(
                    'block px-4 py-3 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-teal-50 text-teal-700 font-semibold'
                      : 'text-gray-700 hover:bg-gray-50'
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
            <hr className="my-2 border-gray-100" />
            {user ? (
              <div className="space-y-1 pb-2">
                <div className="px-4 py-2 bg-gray-50 rounded-lg mb-2">
                  <p className="text-xs font-semibold text-gray-800">{user.fullName}</p>
                  <p className="text-xs text-gray-500">{user.email} · <span className="text-teal-700 font-bold">{user.role}</span></p>
                </div>
                {user.role === 'ADMIN' && (
                  <Link
                    to="/admin"
                    onClick={() => setIsMenuOpen(false)}
                    className="block px-4 py-2 text-sm text-teal-700 font-medium hover:bg-teal-50 rounded-lg"
                  >
                    🛡️ Admin Dashboard
                  </Link>
                )}
                {(user.role === 'DOCTOR' || user.role === 'ADMIN') && (
                  <Link
                    to="/doctor/communication"
                    onClick={() => setIsMenuOpen(false)}
                    className="block px-4 py-2 text-sm text-blue-700 font-medium hover:bg-blue-50 rounded-lg"
                  >
                    💬 {t('nav.connect')}
                  </Link>
                )}
                {user.role === 'DOCTOR' && (
                  <Link
                    to="/doctor/calendar"
                    onClick={() => setIsMenuOpen(false)}
                    className="block px-4 py-2 text-sm text-teal-700 font-medium hover:bg-teal-50 rounded-lg"
                  >
                    📅 {t('nav.mySchedule')}
                  </Link>
                )}
                {user.role === 'DOCTOR' && (
                  <Link
                    to="/doctor/consultations"
                    onClick={() => setIsMenuOpen(false)}
                    className="block px-4 py-2 text-sm text-teal-700 font-medium hover:bg-teal-50 rounded-lg"
                  >
                    🩺 {t('nav.myConsultations')}
                  </Link>
                )}
                <button
                  onClick={() => { setIsMenuOpen(false); logout(); }}
                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg font-medium"
                >
                  🚪 {t('nav.logout')}
                </button>
              </div>
            ) : (
              <div className="flex gap-2 pb-2">
                <Link
                  to="/login"
                  onClick={() => setIsMenuOpen(false)}
                  className="flex-1 text-center px-4 py-2.5 text-sm font-medium text-teal-700
                             border border-teal-200 rounded-lg hover:bg-teal-50 transition-colors"
                >
                  {t('nav.login')}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setIsMenuOpen(false)}
                  className="flex-1 text-center px-4 py-2.5 text-sm font-semibold text-white
                             bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors"
                >
                  {t('nav.register')}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
