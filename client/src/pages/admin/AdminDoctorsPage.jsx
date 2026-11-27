/**
 * Admin Doctors Page — Create, view, and manage doctor accounts.
 * Route: /admin/doctors
 */

import { useEffect, useState } from 'react';
import api from '../../config/apiClient';
import Modal from '../../components/admin/Modal';

import { T } from '../../i18n/adminDict';
export default function AdminDoctorsPage() {
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editDoctor, setEditDoctor] = useState(null);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    departmentId: '',
    specialty: '',
    experience: 5,
    description: '',
    dailyCapacity: 20,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function load() {
    setLoading(true);
    Promise.all([
      api.get('/api/admin/doctors'),
      api.get('/api/admin/departments'),
    ])
      .then(([d, dept]) => {
        setDoctors(d.data.data);
        setDepartments(dept.data.data.filter(d => d.isActive));
      })
      .catch(() => setError('Failed to load.'))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  function openAdd() {
    setEditDoctor(null);
    setForm({
      fullName: '',
      email: '',
      password: '',
      departmentId: '',
      specialty: '',
      experience: 5,
      description: '',
      dailyCapacity: 20,
    });
    setModal(true);
    setError('');
  }

  function openEdit(doc) {
    setEditDoctor(doc);
    setForm({
      fullName: doc.User?.fullName || '',
      email: doc.User?.email || '',
      password: '',
      departmentId: doc.Department?.id || '',
      specialty: doc.specialty || '',
      experience: doc.experience ?? 5,
      description: doc.description || '',
      dailyCapacity: doc.dailyCapacity ?? 20,
    });
    setModal(true);
    setError('');
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      if (!editDoctor) {
        await api.post('/api/admin/doctors', form);
      } else {
        await api.put(`/api/admin/doctors/${editDoctor.id}`, {
          fullName: form.fullName,
          email: form.email,
          departmentId: form.departmentId,
          specialty: form.specialty,
          experience: form.experience,
          description: form.description,
          dailyCapacity: form.dailyCapacity,
        });
      }
      setModal(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(doc) {
    try {
      await api.put(`/api/admin/doctors/${doc.id}`, { isActive: !doc.isActive });
      load();
    } catch { setError('Failed to update doctor.'); }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{T("Doctors")}</h1>
          <p className="text-sm text-gray-500 mt-1">{T("Manage doctor accounts and assignments")}</p>
        </div>
        <button onClick={openAdd} className="px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-xl hover:bg-teal-700 transition-colors">
          {T("+ Add Doctor")}
        </button>
      </div>

      {error && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-xl text-sm">{error}</div>}

      {loading ? (
        <div className="text-gray-400 text-center py-16">{T("Loading…")}</div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Doctor', 'Email', 'Department', 'Tickets', 'Consultations', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-start px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {doctors.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-12 text-gray-400">{T("No doctors yet.")}</td></tr>
              ) : doctors.map(doc => (
                <tr key={doc.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-gray-900">{doc.User?.fullName}</p>
                    {doc.specialty && <p className="text-xs text-teal-600">{doc.specialty}</p>}
                  </td>
                  <td className="px-5 py-3 text-gray-500">{doc.User?.email}</td>
                  <td className="px-5 py-3 text-gray-600">{doc.Department?.name || '—'}</td>
                  <td className="px-5 py-3 text-gray-600">{doc._count?.QueueTicket ?? 0}</td>
                  <td className="px-5 py-3 text-gray-600">{doc._count?.Consultation ?? 0}</td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      doc.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}>{doc.isActive ? 'Active' : 'Inactive'}</span>
                  </td>
                  <td className="px-5 py-3 space-x-2">
                    <button onClick={() => openEdit(doc)} className="text-teal-600 hover:underline text-xs font-medium">{T("Edit")}</button>
                    <button onClick={() => toggleActive(doc)} className="text-gray-400 hover:text-gray-600 text-xs font-medium">
                      {doc.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <Modal title={editDoctor ? 'Edit Doctor' : 'Add Doctor'} onClose={() => setModal(false)}>
          <div className="space-y-4">
            {error && <p className="text-red-500 text-sm">{error}</p>}
            {[
              { key: 'fullName', label: 'Full Name *', type: 'text' },
              { key: 'email', label: 'Email *', type: 'email' },
              ...(!editDoctor ? [{ key: 'password', label: 'Password *', type: 'password' }] : []),
            ].map(({ key, label, type }) => (
              <div key={key}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                <input type={type} value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none" />
              </div>
            ))}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{T("Specialty / Title")}</label>
              <input type="text" placeholder={T("e.g. Consultant Cardiologist")} value={form.specialty} onChange={e => setForm(f => ({ ...f, specialty: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{T("Experience (Years)")}</label>
                <input type="number" min="0" value={form.experience} onChange={e => setForm(f => ({ ...f, experience: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{T("Daily Capacity")}</label>
                <input type="number" min="1" value={form.dailyCapacity} onChange={e => setForm(f => ({ ...f, dailyCapacity: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{T("Doctor Bio / Description")}</label>
              <textarea rows={2} placeholder={T("Short description of experience and clinical focus…")} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none resize-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{T("Department *")}</label>
              <select value={form.departmentId} onChange={e => setForm(f => ({ ...f, departmentId: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none">
                <option value="">{T("Select department…")}</option>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setModal(false)} className="flex-1 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">{T("Cancel")}</button>
              <button onClick={handleSave} disabled={saving}
                className="flex-1 py-2 bg-teal-600 text-white rounded-xl text-sm font-medium hover:bg-teal-700 disabled:opacity-50">
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
