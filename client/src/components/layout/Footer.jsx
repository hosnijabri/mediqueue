import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Stethoscope, Heart, Phone, Mail, MapPin } from 'lucide-react';
// Social icons — using simple SVG placeholders since lucide-react v0.x renamed these
const FacebookIcon  = () => <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>;
const TwitterIcon   = () => <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4"><path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z"/></svg>;
const InstagramIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>;

export default function Footer() {
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === 'ar';

  return (
    <footer className="bg-gray-900 text-gray-300">
      {/* Main Footer */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">

          {/* Brand Column */}
          <div className="lg:col-span-1">
            <Link to="/" className="flex items-center gap-2 mb-4">
              <div className="w-9 h-9 bg-teal-600 rounded-xl flex items-center justify-center">
                <Stethoscope className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-white">
                Medi<span className="text-teal-400">Queue</span>
              </span>
            </Link>
            <p className="text-sm text-gray-400 leading-relaxed mb-4">
              {isArabic
                ? 'نظام ذكي لإدارة طوابير المستشفى. احجز من المنزل وتابع دورك في الوقت الفعلي.'
                : 'Smart hospital queue management. Book from home and track your turn in real-time.'
              }
            </p>
            <div className="flex gap-3">
              {[FacebookIcon, TwitterIcon, InstagramIcon].map((Icon, i) => (
                <a key={i} href="#"
                   className="w-9 h-9 bg-gray-800 hover:bg-teal-600 rounded-lg flex items-center
                              justify-center transition-colors">
                  <Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-white font-semibold mb-4">
              {isArabic ? 'روابط سريعة' : 'Quick Links'}
            </h3>
            <ul className="space-y-2">
              {[
                { to: '/',            label: isArabic ? 'الرئيسية'   : 'Home'         },
                { to: '/departments', label: isArabic ? 'الأقسام'    : 'Departments'  },
                { to: '/doctors',     label: isArabic ? 'الأطباء'    : 'Doctors'      },
                { to: '/reservation', label: isArabic ? 'احجز موعد'  : 'Book Appointment' },
                { to: '/checkin',     label: isArabic ? 'تسجيل الوصول' : 'Check In'   },
              ].map((link) => (
                <li key={link.to}>
                  <Link to={link.to}
                        className="text-sm text-gray-400 hover:text-teal-400 transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Departments */}
          <div>
            <h3 className="text-white font-semibold mb-4">
              {isArabic ? 'الأقسام الرئيسية' : 'Departments'}
            </h3>
            <ul className="space-y-2">
              {[
                isArabic ? 'أمراض القلب'    : 'Cardiology',
                isArabic ? 'الأمراض الجلدية': 'Dermatology',
                isArabic ? 'طب الأعصاب'    : 'Neurology',
                isArabic ? 'طب الأطفال'     : 'Pediatrics',
                isArabic ? 'جراحة العظام'   : 'Orthopedics',
                isArabic ? 'الطب العام'     : 'General Medicine',
              ].map((dept) => (
                <li key={dept}>
                  <Link to="/departments"
                        className="text-sm text-gray-400 hover:text-teal-400 transition-colors">
                    {dept}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-white font-semibold mb-4">
              {isArabic ? 'تواصل معنا' : 'Contact'}
            </h3>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
                <span className="text-sm text-gray-400">
                  {isArabic ? 'شارع الحبيب بورقيبة، تونس' : '123 Medical Center Drive, City'}
                </span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-teal-400 shrink-0" />
                <span className="text-sm text-gray-400 font-mono">+216 71 000 000</span>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-teal-400 shrink-0" />
                <span className="text-sm text-gray-400">info@mediqueue.health</span>
              </li>
            </ul>

            {/* Emergency Notice */}
            <div className="mt-4 p-3 bg-red-900/30 border border-red-800/50 rounded-lg">
              <p className="text-xs text-red-300 font-medium">
                {isArabic
                  ? '🚨 للطوارئ: اتصل بـ 190 أو توجه لقسم الطوارئ مباشرة.'
                  : '🚨 Emergencies: Call 911 or go directly to the ER.'
                }
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4
                        flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-gray-500">
            © 2025 MediQueue. {isArabic ? 'جميع الحقوق محفوظة.' : 'All rights reserved.'}
          </p>
          <p className="text-xs text-gray-500 flex items-center gap-1">
            {isArabic ? 'صُنع بـ' : 'Made with'} <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
            {isArabic ? 'لخدمة المرضى' : 'for better patient care'}
          </p>
        </div>
      </div>
    </footer>
  );
}
