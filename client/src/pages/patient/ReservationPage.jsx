// ── Reservation Page ──────────────────────────────────────────────────────
// Fully integrated with real PostgreSQL database via API.
// Allows patients to select active departments and doctors,
// and submits real reservations into the database.

import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDays, User, Phone, IdCard, FileText, ChevronRight, AlertCircle } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import Button from '../../components/common/Button';
import apiClient from '../../config/apiClient';

// Simple date helper
function getTodayAndTomorrow() {
  const today    = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const fmt = (d) => d.toISOString().split('T')[0]; // YYYY-MM-DD
  return { today: fmt(today), tomorrow: fmt(tomorrow) };
}

// Free 15-minute slots for one available day (server also enforces working hours + no double booking)
function freeSlots(day) {
  if (!day?.start) return [];
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const now = new Date();
  const earliest = day.date === now.toLocaleDateString('en-CA') ? now.getHours() * 60 + now.getMinutes() : 0;
  const slots = [];
  for (let m = toMin(day.start); m < toMin(day.end); m += 15) {
    const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    if (m > earliest && !day.taken?.includes(t)) slots.push(t);
  }
  return slots;
}

// ── Stable InputWrapper declared OUTSIDE parent component ──────────────────
// This ensures React never destroys and remounts input DOM elements while typing.
function InputWrapper({ label, error, icon: Icon, children }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-1.5">{label}</label>
      <div className="relative">
        {Icon && (
          <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        )}
        {children}
      </div>
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}

const inputClass = (hasIcon, hasError) =>
  `w-full ${hasIcon ? 'pl-10' : 'pl-4'} pr-4 py-3 text-sm border rounded-xl
   focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent
   ${hasError ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-white'}`;

export default function ReservationPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const lang = i18n.language;
  const [searchParams] = useSearchParams();

  const preSelectedDoctorId = searchParams.get('doctor') || null;
  const preSelectedDeptId   = searchParams.get('dept') || null;

  const { today } = getTodayAndTomorrow();

  // Data states
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [apiError, setApiError] = useState('');

  // Form state
  const [form, setForm] = useState({
    departmentId: preSelectedDeptId || '',
    doctorId:     preSelectedDoctorId || '',
    date:         today,
    time:         '',
    fullName:     '',
    phone:        '',
    nationalId:   '',
    notes:        '',
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch departments and doctors from PostgreSQL
  useEffect(() => {
    let isMounted = true;
    setLoadingData(true);

    Promise.all([
      apiClient.get('/departments'),
      apiClient.get('/doctors'),
    ])
      .then(([deptRes, docRes]) => {
        if (!isMounted) return;
        const deptList = deptRes.data?.data || [];
        const docList  = docRes.data?.data || [];
        setDepartments(deptList);
        setDoctors(docList);

        // If preselected doctor, resolve department
        if (preSelectedDoctorId) {
          const matchedDoc = docList.find((d) => String(d.id) === String(preSelectedDoctorId));
          if (matchedDoc) {
            setForm((prev) => ({
              ...prev,
              doctorId: matchedDoc.id,
              departmentId: matchedDoc.departmentId || prev.departmentId,
            }));
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load reservation data:', err);
        if (isMounted) setApiError('Failed to load available departments and doctors.');
      })
      .finally(() => {
        if (isMounted) setLoadingData(false);
      });

    return () => { isMounted = false; };
  }, [preSelectedDoctorId]);

  // Load bookable dates for the selected doctor (server enforces the same rules)
  const [availableDays, setAvailableDays] = useState([]);
  useEffect(() => {
    if (!form.doctorId) { setAvailableDays([]); return; }
    let isMounted = true;
    apiClient.get(`/doctors/${form.doctorId}/availability`, { params: { days: 60 } })
      .then((res) => {
        if (!isMounted) return;
        const list = (res.data?.data || []).filter((d) => freeSlots(d).length);
        setAvailableDays(list);
        setForm((prev) => {
          const day = list.find((d) => d.date === prev.date) || list[0];
          return { ...prev, date: day?.date || '', time: freeSlots(day)[0] || '' };
        });
      })
      .catch(() => isMounted && setAvailableDays([]));
    return () => { isMounted = false; };
  }, [form.doctorId]);
  const selectedDay = availableDays.find((d) => d.date === form.date);

  // Filter available doctors for selected department
  const availableDoctors = form.departmentId
    ? doctors.filter((d) => String(d.departmentId) === String(form.departmentId))
    : doctors;

  // Handle input change
  const handleChange = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'date') next.time = freeSlots(availableDays.find((d) => d.date === value))[0] || '';
      // If department changes, reset doctor if they don't belong to the new department
      if (field === 'departmentId') {
        const stillValid = doctors.some(
          (d) => String(d.departmentId) === String(value) && String(d.id) === String(prev.doctorId)
        );
        if (!stillValid) next.doctorId = '';
      }
      return next;
    });

    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
    if (apiError) setApiError('');
  };

  // Validation
  const validate = () => {
    const newErrors = {};
    if (!form.departmentId) newErrors.departmentId = lang === 'ar' ? 'اختر القسم' : 'Please select a department';
    if (!form.doctorId)     newErrors.doctorId     = lang === 'ar' ? 'اختر الطبيب' : 'Please select a doctor';
    if (form.doctorId && !selectedDay) newErrors.date = lang === 'ar' ? 'لا توجد مواعيد متاحة' : 'No available date for this doctor';
    if (selectedDay && !freeSlots(selectedDay).includes(form.time))
      newErrors.time = lang === 'ar' ? 'اختر وقتاً متاحاً' : 'Please choose an available time';
    if (!form.fullName.trim()) newErrors.fullName  = lang === 'ar' ? 'أدخل الاسم' : 'Full name is required';
    if (!/^\d{8}$/.test(form.phone.trim())) newErrors.phone = lang === 'ar' ? 'يجب أن يتكون رقم الهاتف من 8 أرقام بالضبط' : 'Phone number must be exactly 8 digits';
    return newErrors;
  };

  // Submit handler -> real PostgreSQL reservation
  const handleSubmit = async (e) => {
    e.preventDefault();
    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) { setErrors(newErrors); return; }

    setIsSubmitting(true);
    setApiError('');

    try {
      const res = await apiClient.post('/reservations', {
        doctorId: form.doctorId,
        departmentId: form.departmentId,
        date: form.date,
        time: form.time,
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        nationalId: form.nationalId?.trim() || null,
        notes: form.notes?.trim() || null,
      });

      if (res.data?.success && res.data?.data) {
        navigate('/confirmation', {
          state: {
            ...res.data.data,
            isDemoData: false,
          },
        });
      } else {
        setApiError(res.data?.message || 'Failed to submit reservation.');
      }
    } catch (err) {
      console.error('Reservation error:', err);
      setApiError(err.response?.data?.message || 'Server error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageLayout>
      <section className="py-10 lg:py-16 bg-gray-50 min-h-[80vh]">
        <div className="max-w-2xl mx-auto px-4 sm:px-6">

          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-teal-100 rounded-2xl mb-4">
              <CalendarDays className="w-7 h-7 text-teal-600" />
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-gray-900 mb-2">
              {t('reservation.title')}
            </h1>
            <p className="text-gray-500 text-sm max-w-md mx-auto">
              {t('reservation.subtitle', 'Book an appointment with an authorized specialist.')}
            </p>
          </div>

          {apiError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-3 text-red-700 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{apiError}</span>
            </div>
          )}

          {/* Form Card */}
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">

            {/* Section: Appointment Details */}
            <div>
              <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wide mb-4">
                {lang === 'ar' ? 'تفاصيل الموعد' : 'Appointment Details'}
              </h2>

              <div className="space-y-4">
                {/* Department */}
                <InputWrapper
                  label={lang === 'ar' ? 'القسم الطبي' : 'Department'}
                  error={errors.departmentId}
                >
                  <select
                    value={form.departmentId}
                    onChange={handleChange('departmentId')}
                    disabled={loadingData}
                    className={inputClass(false, errors.departmentId)}
                  >
                    <option value="">{lang === 'ar' ? '— اختر القسم —' : '— Select Department —'}</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {typeof d.name === 'string' ? d.name : (d.name?.[lang] || d.name?.en)}
                        {` (${d.doctorCount ?? 0} ${lang === 'ar' ? 'أطباء' : 'doctors'})`}
                      </option>
                    ))}
                  </select>
                </InputWrapper>

                {/* Doctor */}
                <InputWrapper
                  label={lang === 'ar' ? 'الطبيب' : 'Doctor'}
                  error={errors.doctorId}
                >
                  <select
                    value={form.doctorId}
                    onChange={handleChange('doctorId')}
                    disabled={loadingData || !form.departmentId}
                    className={inputClass(false, errors.doctorId) + (form.departmentId ? '' : ' opacity-50 cursor-not-allowed')}
                  >
                    <option value="">
                      {!form.departmentId
                        ? (lang === 'ar' ? '— اختر القسم أولاً —' : '— Select department first —')
                        : (lang === 'ar' ? '— اختر الطبيب —' : '— Select Doctor —')}
                    </option>
                    {availableDoctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name || d.fullName} — {d.specialty || d.departmentName}
                        {!d.isAvailable ? (lang === 'ar' ? ' (مشغول)' : ' (Busy)') : ''}
                      </option>
                    ))}
                  </select>
                </InputWrapper>

                {/* Date */}
                <InputWrapper
                  label={t('reservation.selectDate')}
                  icon={CalendarDays}
                  error={errors.date}
                >
                  <select
                    value={form.date}
                    onChange={handleChange('date')}
                    disabled={!form.doctorId || availableDays.length === 0}
                    className={inputClass(true, errors.date) + (form.doctorId ? '' : ' opacity-50 cursor-not-allowed')}
                  >
                    {!form.doctorId && <option value="">{lang === 'ar' ? '— اختر الطبيب أولاً —' : '— Select doctor first —'}</option>}
                    {form.doctorId && availableDays.length === 0 && <option value="">{lang === 'ar' ? 'لا توجد أيام متاحة' : 'No available days in the next 60 days'}</option>}
                    {availableDays.map((d) => (
                      <option key={d.date} value={d.date}>
                        {new Date(`${d.date}T00:00`).toLocaleDateString(lang === 'ar' ? 'ar' : 'en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                        {d.start ? ` (${d.start} – ${d.end})` : ''}
                      </option>
                    ))}
                  </select>
                </InputWrapper>

                {selectedDay && (
                  <InputWrapper label={lang === 'ar' ? 'الوقت' : 'Time'} error={errors.time}>
                    <select value={form.time} onChange={handleChange('time')} className={inputClass(false, errors.time)}>
                      {freeSlots(selectedDay).map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </InputWrapper>
                )}
              </div>
            </div>

            <hr className="border-gray-100" />

            {/* Section: Patient Details */}
            <div>
              <h2 className="text-sm font-bold text-gray-400 uppercase tracking-wide mb-4">
                {lang === 'ar' ? 'بيانات المريض' : 'Patient Details'}
              </h2>

              <div className="space-y-4">
                <InputWrapper
                  label={t('reservation.fullName')}
                  error={errors.fullName}
                  icon={User}
                >
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={handleChange('fullName')}
                    placeholder={lang === 'ar' ? 'الاسم الكامل' : 'Your full name'}
                    className={inputClass(true, errors.fullName)}
                  />
                </InputWrapper>

                <InputWrapper
                  label={t('reservation.phone')}
                  error={errors.phone}
                  icon={Phone}
                >
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={8}
                    value={form.phone}
                    onChange={handleChange('phone')}
                    placeholder="XXXXXXXX"
                    className={inputClass(true, errors.phone)}
                  />
                </InputWrapper>

                <InputWrapper
                  label={t('reservation.nationalId')}
                  icon={IdCard}
                >
                  <input
                    type="text"
                    value={form.nationalId}
                    onChange={handleChange('nationalId')}
                    placeholder={lang === 'ar' ? 'رقم الهوية الوطنية' : 'Optional'}
                    className={inputClass(true, false)}
                  />
                </InputWrapper>

                <InputWrapper
                  label={t('reservation.notes')}
                  icon={FileText}
                >
                  <textarea
                    value={form.notes}
                    onChange={handleChange('notes')}
                    placeholder={t('reservation.notesPlaceholder')}
                    rows={3}
                    className={`${inputClass(true, false)} resize-none`}
                  />
                </InputWrapper>
              </div>
            </div>

            {/* Submit */}
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              className="w-full"
              icon={<ChevronRight className="w-5 h-5" />}
            >
              {isSubmitting ? t('reservation.submitting') : t('reservation.submit')}
            </Button>
          </form>
        </div>
      </section>
    </PageLayout>
  );
}
