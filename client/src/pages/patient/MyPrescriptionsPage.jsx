// "My prescriptions": the signed-in patient's prescriptions, printable as PDF. Route: /my-prescriptions (PATIENT only).
import { useCallback } from 'react';
import PageLayout from '../../components/layout/PageLayout';
import PatientPrescriptions from '../../components/common/PatientPrescriptions';
import api from '../../config/apiClient';
import { T } from '../../i18n/adminDict';

export default function MyPrescriptionsPage() {
  const load = useCallback(() => api.get('/api/clinical/my/prescriptions').then((r) => r.data.data), []);
  return (
    <PageLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">{T('My prescriptions')}</h1>
        <PatientPrescriptions load={load} />
      </div>
    </PageLayout>
  );
}
