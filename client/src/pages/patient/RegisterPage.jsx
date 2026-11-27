import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mail, Lock, User, Phone, Stethoscope, Eye, EyeOff } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import Button from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';

function Field({ field, label, type = 'text', placeholder, icon: Icon, autoComplete, value, onChange, error, showPwd, onTogglePwd }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-1.5">{label}</label>
      <div className="relative">
        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type={type === 'password' ? (showPwd ? 'text' : 'password') : type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={`w-full pl-10 ${type === 'password' ? 'pr-10' : 'pr-4'} py-3 text-sm
                      border rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500
                      ${error ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-white'}`}
        />
        {type === 'password' && (
          <button type="button" onClick={onTogglePwd} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
            {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}

export default function RegisterPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { register } = useAuth();
  const lang = i18n.language;

  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirmPassword: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
    if (apiError) setApiError('');
  };

  const validate = () => {
    const e = {};
    if (!form.fullName.trim()) e.fullName = lang === 'ar' ? 'الاسم مطلوب' : 'Full name required';
    if (!form.email.includes('@')) e.email = lang === 'ar' ? 'بريد إلكتروني غير صالح' : 'Invalid email';
    if (form.password.length < 8) e.password = lang === 'ar' ? 'الحد الأدنى 8 أحرف' : 'Minimum 8 characters';
    if (form.password !== form.confirmPassword) e.confirmPassword = lang === 'ar' ? 'كلمات المرور غير متطابقة' : 'Passwords do not match';
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    
    setLoading(true);
    setApiError('');
    setSuccessMsg('');

    try {
      const result = await register({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        password: form.password,
        confirmPassword: form.confirmPassword,
      });

      if (result.success) {
        setSuccessMsg(lang === 'ar' ? '✅ تم إنشاء الحساب بنجاح! جاري تحويلك...' : '✅ Account created successfully! Redirecting...');
        setTimeout(() => {
          navigate('/');
        }, 1500);
      } else {
        setApiError(result.message || (lang === 'ar' ? 'حدث خطأ ما' : 'Something went wrong'));
      }
    } catch (error) {
      if (error.response?.data?.message) {
        setApiError(error.response.data.message);
      } else {
        setApiError(lang === 'ar' ? '⚠️ حدث خطأ أثناء التسجيل. يُرجى المحاولة لاحقاً.' : '⚠️ Something went wrong during registration. Please try again later.');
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
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14
                            bg-teal-600 rounded-2xl shadow-lg mb-4">
              <Stethoscope className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-2xl font-extrabold text-gray-900">{t('auth.registerTitle')}</h1>
            <p className="text-gray-500 text-sm mt-1">{t('auth.registerSubtitle')}</p>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            {apiError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                <p className="text-sm text-red-600 font-medium">{apiError}</p>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-xl">
                <p className="text-sm text-green-700 font-medium">{successMsg}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Field
                field="fullName"
                label={t('auth.fullName')}
                placeholder={lang === 'ar' ? 'الاسم الكامل' : 'John Doe'}
                icon={User}
                value={form.fullName}
                onChange={handleChange('fullName')}
                error={errors.fullName}
              />
              <Field
                field="email"
                label={t('auth.email')}
                type="email"
                placeholder="you@example.com"
                icon={Mail}
                autoComplete="email"
                value={form.email}
                onChange={handleChange('email')}
                error={errors.email}
              />
              <Field
                field="phone"
                label={t('auth.phone')}
                type="tel"
                placeholder="+216 XX XXX XXX"
                icon={Phone}
                value={form.phone}
                onChange={handleChange('phone')}
                error={errors.phone}
              />
              <Field
                field="password"
                label={t('auth.password')}
                type="password"
                placeholder="••••••••"
                icon={Lock}
                autoComplete="new-password"
                value={form.password}
                onChange={handleChange('password')}
                error={errors.password}
                showPwd={showPwd}
                onTogglePwd={() => setShowPwd(!showPwd)}
              />
              <Field
                field="confirmPassword"
                label={t('auth.confirmPassword')}
                type="password"
                placeholder="••••••••"
                icon={Lock}
                value={form.confirmPassword}
                onChange={handleChange('confirmPassword')}
                error={errors.confirmPassword}
                showPwd={showPwd}
                onTogglePwd={() => setShowPwd(!showPwd)}
              />

              <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
                {t('auth.registerBtn')}
              </Button>
            </form>

            <p className="text-center text-sm text-gray-500 mt-5">
              {t('auth.hasAccount')}{' '}
              <Link to="/login" className="text-teal-600 font-semibold hover:underline">
                {t('auth.loginLink')}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
