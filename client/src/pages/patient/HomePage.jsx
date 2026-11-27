// ── Home Page ─────────────────────────────────────────────────────────────
// The landing page. Sections:
//  1. Hero — big title, subtitle, two CTAs, animated graphic
//  2. Stats bar — key numbers
//  3. How it works — 4 numbered steps
//  4. Featured departments — 6 department cards
//  5. Why MediQueue — 4 feature benefits
//  6. CTA banner — final call to action

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight, CheckCircle, Clock, Shield, Users,
  Smartphone, ClipboardList, QrCode, Bell,
} from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import DepartmentCard from '../../components/common/DepartmentCard';
import Button from '../../components/common/Button';
import AnatomyShowcase from '../../features/anatomy/AnatomyShowcase';
import apiClient from '../../config/apiClient';
import { hospitalStats } from '../../data/demo';

// ── Step card for "How it works" section ──────────────────────────────────
function StepCard({ number, icon: Icon, title, description, isLast }) {
  return (
    <div className="relative flex flex-col items-center text-center">
      {/* Connector line (hidden on last step) */}
      {!isLast && (
        <div className="hidden lg:block absolute top-8 left-1/2 w-full h-0.5 bg-teal-100 z-0" />
      )}

      {/* Step bubble */}
      <div className="relative z-10 w-16 h-16 bg-teal-600 rounded-2xl flex items-center
                      justify-center shadow-lg shadow-teal-200 mb-4">
        <Icon className="w-7 h-7 text-white" />
        <span className="absolute -top-2 -right-2 w-6 h-6 bg-white border-2 border-teal-600
                         rounded-full text-teal-700 text-xs font-bold flex items-center justify-center">
          {number}
        </span>
      </div>

      <h3 className="text-base font-bold text-gray-900 mb-2">{title}</h3>
      <p className="text-sm text-gray-500 leading-relaxed max-w-[200px]">{description}</p>
    </div>
  );
}

// ── Why card ──────────────────────────────────────────────────────────────
function WhyCard({ icon: Icon, title, description, color }) {
  const colorClasses = {
    teal:  'bg-teal-50 text-teal-600',
    blue:  'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    amber: 'bg-amber-50 text-amber-600',
  };
  return (
    <div className="flex gap-4 p-5 rounded-2xl bg-white border border-gray-100 shadow-sm
                    hover:shadow-md transition-shadow">
      <div className={`w-12 h-12 rounded-xl ${colorClasses[color]} flex items-center justify-center shrink-0`}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <h3 className="font-bold text-gray-900 mb-1">{title}</h3>
        <p className="text-sm text-gray-500 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────
export default function HomePage() {
  const { t } = useTranslation();
  const [departments, setDepartments] = useState([]);

  useEffect(() => {
    apiClient.get('/departments')
      .then(res => {
        if (res.data?.success) setDepartments(res.data.data);
      })
      .catch(console.error);
  }, []);

  // Show first 6 departments on home page
  const featuredDepts = departments.slice(0, 6);

  const steps = [
    { icon: Smartphone,    titleKey: 'home.step1Title', descKey: 'home.step1Desc' },
    { icon: ClipboardList, titleKey: 'home.step2Title', descKey: 'home.step2Desc' },
    { icon: QrCode,        titleKey: 'home.step3Title', descKey: 'home.step3Desc' },
    { icon: Bell,          titleKey: 'home.step4Title', descKey: 'home.step4Desc' },
  ];

  const whyItems = [
    { icon: Clock,    titleKey: 'home.why1Title', descKey: 'home.why1Desc', color: 'teal'  },
    { icon: Shield,   titleKey: 'home.why2Title', descKey: 'home.why2Desc', color: 'blue'  },
    { icon: Bell,     titleKey: 'home.why3Title', descKey: 'home.why3Desc', color: 'green' },
    { icon: Users,    titleKey: 'home.why4Title', descKey: 'home.why4Desc', color: 'amber' },
  ];

  return (
    <PageLayout>

      {/* ═══════════════════════════════════════════════════════ */}
      {/* 1. HERO SECTION                                         */}
      {/* ═══════════════════════════════════════════════════════ */}
      <section className="relative bg-gradient-to-br from-teal-600 via-teal-700 to-teal-800 overflow-hidden">
        {/* Decorative circles */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-white/5 rounded-full
                        translate-x-1/2 -translate-y-1/4 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-white/5 rounded-full
                        -translate-x-1/2 translate-y-1/2 pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="grid lg:grid-cols-2 gap-12 items-center">

            {/* Left: Text Content */}
            <div className="animate-fade-in-up">
              {/* Badge */}
              <div className="inline-flex items-center gap-2 bg-white/20 text-white text-xs
                              font-semibold px-3 py-1.5 rounded-full mb-6 backdrop-blur-sm">
                <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                Live Queue Management
              </div>

              <h1 className="text-4xl lg:text-5xl xl:text-6xl font-extrabold text-white
                             leading-tight mb-6 text-balance">
                {t('home.heroTitle')}
              </h1>

              <p className="text-lg text-teal-100 leading-relaxed mb-8 max-w-lg">
                {t('home.heroSubtitle')}
              </p>

              {/* CTA buttons */}
              <div className="flex flex-wrap gap-3">
                <Link to="/reservation">
                  <Button variant="white" size="lg" icon={<ArrowRight className="w-5 h-5" />}>
                    {t('home.heroBtn')}
                  </Button>
                </Link>
                <Link to="/departments">
                  <Button
                    variant="outline"
                    size="lg"
                    className="border-white/40 text-white hover:bg-white/10"
                  >
                    {t('home.heroSecondary')}
                  </Button>
                </Link>
              </div>

              {/* Trust signals */}
              <div className="mt-8 flex items-center gap-4 text-teal-200 text-sm">
                {['Secure & Private', 'No App Required', 'Real-Time Updates'].map((text) => (
                  <span key={text} className="flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-green-400" />
                    {text}
                  </span>
                ))}
              </div>
            </div>

            {/* Right: Floating Queue Card Demo */}
            <div className="hidden lg:flex justify-center">
              <div className="relative">
                {/* Main card */}
                <div className="bg-white rounded-3xl shadow-2xl p-6 w-80">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-xs text-gray-500 font-medium">CARDIOLOGY</p>
                      <p className="text-sm font-bold text-gray-900">Dr. Ahmed Al-Rashid</p>
                    </div>
                    <div className="w-10 h-10 bg-teal-600 rounded-xl flex items-center justify-center">
                      <span className="text-white font-bold text-sm">45</span>
                    </div>
                  </div>

                  {/* Queue progress */}
                  <div className="mb-4">
                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                      <span>Queue Position</span>
                      <span className="font-semibold text-teal-600">3 of 12</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full">
                      <div className="h-2 bg-teal-500 rounded-full" style={{ width: '25%' }} />
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-sm text-gray-600">
                      <Clock className="w-4 h-4 text-teal-500" />
                      <span>≈ 25 min wait</span>
                    </div>
                    <span className="text-xs bg-green-50 text-green-700 font-medium px-2 py-1 rounded-full">
                      Waiting
                    </span>
                  </div>

                  {/* Mini patient list */}
                  <div className="mt-4 pt-4 border-t border-gray-50 space-y-2">
                    {[
                      { num: 43, status: 'In Progress', color: 'bg-blue-500' },
                      { num: 44, status: 'Called',      color: 'bg-amber-500' },
                      { num: 45, status: 'Waiting',     color: 'bg-teal-500' },
                    ].map((item) => (
                      <div key={item.num} className="flex items-center gap-2">
                        <div className={`w-1.5 h-1.5 rounded-full ${item.color}`} />
                        <span className="text-xs text-gray-600">Ticket #{item.num}</span>
                        <span className="text-xs text-gray-400 ml-auto">{item.status}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Floating notification bubble */}
                <div className="absolute -top-4 -right-4 bg-white rounded-2xl shadow-lg px-4 py-2.5
                                border border-teal-100 animate-pulse-ring">
                  <p className="text-xs font-medium text-gray-700">🔔 Your turn soon!</p>
                </div>

                {/* Floating check-in badge */}
                <div className="absolute -bottom-4 -left-4 bg-teal-600 text-white rounded-2xl
                                shadow-lg px-4 py-2.5">
                  <p className="text-xs font-bold">✓ Checked In</p>
                  <p className="text-xs opacity-80">10:32 AM</p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════ */}
      {/* 2. STATS BAR                                            */}
      {/* ═══════════════════════════════════════════════════════ */}
      <section className="bg-white border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { value: hospitalStats.patients,    label: t('home.statsPatients') },
              { value: hospitalStats.doctors,     label: t('home.statsDoctors')  },
              { value: hospitalStats.departments, label: t('home.statsDepts')    },
              { value: hospitalStats.avgWait,     label: t('home.statsTime')     },
            ].map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="text-3xl lg:text-4xl font-extrabold text-teal-600 mb-1">
                  {stat.value}
                </div>
                <div className="text-sm text-gray-500 font-medium">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════ */}
      {/* 3. HOW IT WORKS                                         */}
      {/* ═══════════════════════════════════════════════════════ */}
      <section className="py-16 lg:py-24 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-extrabold text-gray-900 mb-3">
              {t('home.howTitle')}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step, i) => (
              <StepCard
                key={i}
                number={i + 1}
                icon={step.icon}
                title={t(step.titleKey)}
                description={t(step.descKey)}
                isLast={i === steps.length - 1}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════ */}
      {/* 4. FEATURED DEPARTMENTS                                 */}
      {/* ═══════════════════════════════════════════════════════ */}
      <section className="py-16 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-10">
            <div>
              <h2 className="text-3xl lg:text-4xl font-extrabold text-gray-900 mb-2">
                {t('home.deptTitle')}
              </h2>
              <p className="text-gray-500">{t('home.deptSubtitle')}</p>
            </div>
            <Link
              to="/departments"
              className="hidden sm:flex items-center gap-1 text-sm font-semibold
                         text-teal-600 hover:text-teal-700 transition-colors"
            >
              {t('home.viewAll')} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredDepts.map((dept) => (
              <DepartmentCard key={dept.id} department={dept} />
            ))}
          </div>

          <div className="text-center mt-8 sm:hidden">
            <Link to="/departments">
              <Button variant="outline" size="md">
                {t('home.viewAll')} <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Public 3D anatomy showcase (lazy: three.js loads only when scrolled into view) */}
      <AnatomyShowcase />

      {/* ═══════════════════════════════════════════════════════ */}
      {/* 5. WHY MEDIQUEUE                                        */}
      {/* ═══════════════════════════════════════════════════════ */}
      <section className="py-16 lg:py-24 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl lg:text-4xl font-extrabold text-gray-900 mb-3">
              {t('home.whyTitle')}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl mx-auto">
            {whyItems.map((item) => (
              <WhyCard
                key={item.titleKey}
                icon={item.icon}
                title={t(item.titleKey)}
                description={t(item.descKey)}
                color={item.color}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════ */}
      {/* 6. CTA BANNER                                           */}
      {/* ═══════════════════════════════════════════════════════ */}
      <section className="bg-teal-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
          <h2 className="text-3xl lg:text-4xl font-extrabold text-white mb-4">
            {t('home.ctaTitle')}
          </h2>
          <p className="text-teal-100 text-lg mb-8 max-w-xl mx-auto">
            {t('home.ctaDesc')}
          </p>
          <Link to="/register">
            <Button variant="white" size="lg">
              {t('home.ctaBtn')}
            </Button>
          </Link>
        </div>
      </section>

    </PageLayout>
  );
}
