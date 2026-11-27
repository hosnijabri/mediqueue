// ── Doctors Page ──────────────────────────────────────────────────────────
// Shows all active doctors from PostgreSQL.
// Supports department filter via URL query param:
//   /doctors             → all doctors
//   /doctors?dept=ID     → department doctors only

import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Stethoscope, Loader2 } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import DoctorCard from '../../components/common/DoctorCard';
import apiClient from '../../config/apiClient';
import { useSocket } from '../../context/SocketContext';

export default function DoctorsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const isRTL = lang === 'ar';
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;

  // Read ?dept=ID from the URL
  const [searchParams, setSearchParams] = useSearchParams();
  const deptFilter = searchParams.get('dept') || null;

  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch doctors and departments from PostgreSQL
  const fetchData = useCallback(async () => {
    try {
      const [docRes, deptRes] = await Promise.all([
        apiClient.get('/doctors'),
        apiClient.get('/departments'),
      ]);
      if (docRes.data?.success) setDoctors(docRes.data.data);
      if (deptRes.data?.success) setDepartments(deptRes.data.data);
    } catch (err) {
      console.error('Failed to load doctors:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Real-time updates via Socket.IO
  useEffect(() => {
    if (!socket) return;
    const handleUpdate = () => fetchData();

    socket.on('doctor_changed', handleUpdate);
    socket.on('department_changed', handleUpdate);

    return () => {
      socket.off('doctor_changed', handleUpdate);
      socket.off('department_changed', handleUpdate);
    };
  }, [socket, fetchData]);

  // Find the current department object (if a filter is active)
  const currentDept = deptFilter
    ? departments.find((d) => String(d.id) === String(deptFilter))
    : null;

  // Filter doctors list
  const filteredDoctors = deptFilter
    ? doctors.filter((d) => String(d.departmentId) === String(deptFilter))
    : doctors;

  const currentDeptName = currentDept
    ? (typeof currentDept.name === 'string' ? currentDept.name : (currentDept.name?.[lang] || currentDept.name?.en))
    : null;

  const currentDeptDesc = currentDept
    ? (typeof currentDept.description === 'string' ? currentDept.description : (currentDept.description?.[lang] || currentDept.description?.en))
    : null;

  return (
    <PageLayout>
      {/* Page Header */}
      <section className="bg-gradient-to-br from-teal-600 to-teal-800 py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Back button (shown only when filtering by department) */}
          {currentDept && (
            <Link
              to="/departments"
              className="inline-flex items-center gap-2 text-teal-100 hover:text-white
                         text-sm font-medium mb-5 transition-colors"
            >
              {isRTL
                ? <><ArrowRight className="w-4 h-4" /> {t('doctors.backToDepts')}</>
                : <><ArrowLeft  className="w-4 h-4" /> {t('doctors.backToDepts')}</>
              }
            </Link>
          )}

          <div className="text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-white/20
                            rounded-2xl mb-4 backdrop-blur-sm">
              <Stethoscope className="w-7 h-7 text-white" />
            </div>

            {/* Title: either department name or generic title */}
            <h1 className="text-3xl lg:text-4xl font-extrabold text-white mb-3">
              {currentDeptName || t('doctors.title')}
            </h1>
            <p className="text-teal-100 text-lg">
              {currentDeptDesc || t('doctors.subtitle')}
            </p>
          </div>
        </div>
      </section>

      {/* Department filter pills */}
      <section className="bg-white border-b border-gray-100 sticky top-16 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {/* "All" pill */}
            <button
              onClick={() => setSearchParams({})}
              className={`shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-colors
                ${!deptFilter
                  ? 'bg-teal-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
            >
              {lang === 'ar' ? 'الكل' : 'All'}
            </button>

            {/* Department pills */}
            {departments.map((dept) => {
              const dName = typeof dept.name === 'string' ? dept.name : (dept.name?.[lang] || dept.name?.en);
              const isSelected = String(deptFilter) === String(dept.id);
              return (
                <button
                  key={dept.id}
                  onClick={() => setSearchParams({ dept: dept.id })}
                  className={`shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-colors
                    ${isSelected
                      ? 'bg-teal-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                >
                  {dName}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Doctors Grid */}
      <section className="py-10 lg:py-14 bg-gray-50 min-h-[60vh]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
              <Loader2 className="w-8 h-8 animate-spin text-teal-600 mb-3" />
              <p className="text-sm">{t('common.loading', 'Loading doctors…')}</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-gray-500 mb-6">
                {filteredDoctors.length} {lang === 'ar' ? 'طبيب' : 'doctors'}
              </p>

              {filteredDoctors.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredDoctors.map((doctor) => (
                    <DoctorCard key={doctor.id} doctor={doctor} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-20 bg-white rounded-2xl border border-gray-100 p-8">
                  <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-3">
                    <Stethoscope className="w-8 h-8 text-gray-400" />
                  </div>
                  <h3 className="text-base font-bold text-gray-800 mb-1">
                    {lang === 'ar' ? 'لا يوجد أطباء في هذا القسم بعد' : 'No doctors available in this department yet'}
                  </h3>
                  <p className="text-sm text-gray-500">
                    {lang === 'ar' ? 'يرجى اختيار قسم آخر أو التحقق لاحقاً.' : 'Please select another department or check back later.'}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </PageLayout>
  );
}
