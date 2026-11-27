// ── Departments Page ──────────────────────────────────────────────────────
// Shows all hospital departments from PostgreSQL with real-time doctor counts.

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Hospital, Loader2 } from 'lucide-react';
import PageLayout from '../../components/layout/PageLayout';
import DepartmentCard from '../../components/common/DepartmentCard';
import apiClient from '../../config/apiClient';
import { useSocket } from '../../context/SocketContext';

export default function DepartmentsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;

  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  const fetchDepartments = useCallback(async () => {
    try {
      const res = await apiClient.get('/departments');
      if (res.data?.success) {
        setDepartments(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load departments:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  // Real-time updates via Socket.IO: auto-refresh when doctor or department changes
  useEffect(() => {
    if (!socket) return;
    const handleUpdate = () => fetchDepartments();

    socket.on('doctor_changed', handleUpdate);
    socket.on('department_changed', handleUpdate);

    return () => {
      socket.off('doctor_changed', handleUpdate);
      socket.off('department_changed', handleUpdate);
    };
  }, [socket, fetchDepartments]);

  // Filter departments by search query
  const filtered = departments.filter((dept) => {
    const name = typeof dept.name === 'string'
      ? dept.name.toLowerCase()
      : (dept.name?.[lang] || dept.name?.en || '').toLowerCase();
    return name.includes(query.toLowerCase());
  });

  return (
    <PageLayout>
      {/* Page Header */}
      <section className="bg-gradient-to-br from-teal-600 to-teal-800 py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-white/20
                          rounded-2xl mb-4 backdrop-blur-sm">
            <Hospital className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl lg:text-4xl font-extrabold text-white mb-3">
            {t('departments.title')}
          </h1>
          <p className="text-teal-100 text-lg max-w-md mx-auto">
            {t('departments.subtitle')}
          </p>
        </div>
      </section>

      {/* Search Bar */}
      <section className="bg-white border-b border-gray-100 sticky top-16 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="relative max-w-md mx-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('departments.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl
                         focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent
                         bg-gray-50"
            />
          </div>
        </div>
      </section>

      {/* Departments Grid */}
      <section className="py-10 lg:py-14 bg-gray-50 min-h-[60vh]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
              <Loader2 className="w-8 h-8 animate-spin text-teal-600 mb-3" />
              <p className="text-sm">{t('common.loading', 'Loading departments…')}</p>
            </div>
          ) : (
            <>
              {/* Results count */}
              <p className="text-sm text-gray-500 mb-6">
                {filtered.length} {lang === 'ar' ? 'قسم' : 'departments'}{query && ` for "${query}"`}
              </p>

              {filtered.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filtered.map((dept) => (
                    <DepartmentCard key={dept.id} department={dept} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-20">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center
                                  justify-center mx-auto mb-4">
                    <Search className="w-7 h-7 text-gray-400" />
                  </div>
                  <p className="text-gray-500">{t('common.noResults')}</p>
                </div>
              )}
            </>
          )}

        </div>
      </section>
    </PageLayout>
  );
}
