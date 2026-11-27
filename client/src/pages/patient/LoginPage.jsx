import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mail, Lock, Stethoscope, Eye, EyeOff } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import Button from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';

export default function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const lang = i18n.language;

  const [form, setForm] = useState({ email: '', password: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.email || !form.password) {
      setError(lang === 'ar' ? 'يرجى ملء جميع الحقول' : 'Please fill in all fields');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await login(form.email, form.password);
      if (result.success) {
        // Redirect to homepage upon successful login
        navigate('/');
      } else {
        setError(result.message || (lang === 'ar' ? 'بيانات الاعتماد غير صالحة' : 'Invalid email or password'));
      }
    } catch (err) {
      if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else {
        setError(lang === 'ar' ? 'حدث خطأ في الخادم' : 'Failed to connect to authentication server');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageLayout noFooter>
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center
                      bg-gradient-to-br from-teal-50 to-blue-50 py-10 px-4">
        <div className="w-full max-w-md">

          {/* Logo & Heading */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14
                            bg-teal-600 rounded-2xl shadow-lg mb-4">
              <Stethoscope className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-extrabold text-gray-900">{t('auth.loginTitle')}</h1>
            <p className="text-gray-500 text-sm mt-1">{t('auth.loginSubtitle')}</p>
          </div>

          {/* Form Card */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                <p className="text-sm text-red-600 font-medium">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                  {t('auth.email')}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    value={form.email}
                    onChange={handleChange('email')}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    className="w-full pl-10 pr-4 py-3 text-sm border border-gray-200 rounded-xl
                               focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-sm font-semibold text-gray-700">{t('auth.password')}</label>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={form.password}
                    onChange={handleChange('password')}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                    className="w-full pl-10 pr-10 py-3 text-sm border border-gray-200 rounded-xl
                               focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(!showPwd)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
                {t('auth.loginBtn')}
              </Button>
            </form>

            <p className="text-center text-sm text-gray-500 mt-5">
              {t('auth.noAccount')}{' '}
              <Link to="/register" className="text-teal-600 font-semibold hover:underline">
                {t('auth.registerLink')}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
