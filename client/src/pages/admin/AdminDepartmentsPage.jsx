/**
 * Admin Departments Page — CRUD for hospital departments.
 * Route: /admin/departments
 */

import { useEffect, useState } from 'react';
import api from '../../config/apiClient';
import Modal from '../../components/admin/Modal';

import { T } from '../../i18n/adminDict';
export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // null | 'add' | 'edit'
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function load() {
    setLoading(true);
    api.get('/api/admin/departments')
      .then(r => setDepartments(r.data.data))
      .catch(() => setError('Failed to load departments.'))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  function openAdd() {
    setForm({ name: '', description: '' });
    setSelected(null);
    setModal('add');
  }

  function openEdit(dept) {
    setForm({ name: dept.name, description: dept.description || '' });
    setSelected(dept);
    setModal('edit');
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      if (modal === 'add') {
        await api.post('/api/admin/departments', form);
      } else {
        await api.put(`/api/admin/departments/${selected.id}`, { ...form, isActive: selected.isActive });
      }
      setModal(null);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(dept) {
    try {
      await api.put(`/api/admin/departments/${dept.id}`, { isActive: !dept.isActive });
      load();
    } catch { setError('Failed to toggle department.'); }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{T("Departments")}</h1>
          <p className="text-sm text-gray-500 mt-1">{T("Manage hospital departments")}</p>
        </div>
        <button onClick={openAdd} className="px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-xl hover:bg-teal-700 transition-colors">
          {T("+ Add Department")}
        </button>
      </div>

      {error && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-xl text-sm">{error}</div>}

      {loading ? (
        <div className="text-gray-400 text-center py-16">{T("Loading…")}</div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-start px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T("Name")}</th>
                <th className="text-start px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T("Description")}</th>
                <th className="text-center px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T("Active Doctors")}</th>
                <th className="text-center px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T("Status")}</th>
                <th className="text-end px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {departments.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-12 text-gray-400">{T("No departments yet. Add one above.")}</td></tr>
              ) : departments.map(dept => (
                <tr key={dept.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-medium text-gray-900">{dept.name}</td>
                  <td className="px-5 py-3 text-gray-500">{dept.description || '—'}</td>
                  <td className="px-5 py-3 text-center text-gray-700">{dept._count?.Doctor ?? 0}</td>
                  <td className="px-5 py-3 text-center">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      dept.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}>
                      {dept.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-end space-x-2">
                    <button onClick={() => openEdit(dept)} className="text-teal-600 hover:underline text-xs font-medium">{T("Edit")}</button>
                    <button onClick={() => handleToggle(dept)} className="text-gray-400 hover:text-gray-600 text-xs font-medium">
                      {dept.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <Modal title={modal === 'add' ? 'Add Department' : 'Edit Department'} onClose={() => setModal(null)}>
          <div className="space-y-4">
            {error && <p className="text-red-500 text-sm">{error}</p>}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{T("Name *")}</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{T("Description")}</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                rows={3} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none resize-none" />
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setModal(null)} className="flex-1 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">{T("Cancel")}</button>
              <button onClick={handleSave} disabled={saving || !form.name}
                className="flex-1 py-2 bg-teal-600 text-white rounded-xl text-sm font-medium hover:bg-teal-700 disabled:opacity-50 transition-colors">
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
