/**
 * Admin Staff Page — Manage receptionists and admin accounts.
 * Route: /admin/staff
 */

import { useEffect, useState } from 'react';
import api from '../../config/apiClient';
import Modal from '../../components/admin/Modal';

import { T } from '../../i18n/adminDict';
const ROLE_BADGE = {
  ADMIN: 'bg-purple-100 text-purple-700',
  DOCTOR: 'bg-blue-100 text-blue-700',
  RECEPTIONIST: 'bg-teal-100 text-teal-700',
};

export default function AdminStaffPage() {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'RECEPTIONIST' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function load() {
    setLoading(true);
    api.get('/api/admin/staff')
      .then(r => setStaff(r.data.data))
      .catch(() => setError('Failed to load staff.'))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      await api.post('/api/admin/staff', form);
      setModal(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create staff.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(s) {
    try {
      await api.patch(`/api/admin/staff/${s.id}/toggle`);
      load();
    } catch { setError('Failed to update.'); }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{T("Staff")}</h1>
          <p className="text-sm text-gray-500 mt-1">{T("Manage receptionists and administrator accounts")}</p>
        </div>
        <button onClick={() => { setForm({ fullName: '', email: '', password: '', role: 'RECEPTIONIST' }); setError(''); setModal(true); }}
          className="px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-xl hover:bg-teal-700 transition-colors">
          {T("+ Add Staff")}
        </button>
      </div>

      {error && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-xl text-sm">{error}</div>}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              {['Name', 'Email', 'Role', 'Department', 'Status', 'Joined', 'Actions'].map(h => (
                <th key={h} className="text-start px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr><td colSpan={7} className="text-center py-12 text-gray-400">{T("Loading…")}</td></tr>
            ) : staff.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-12 text-gray-400">{T("No staff members yet.")}</td></tr>
            ) : staff.map(s => (
              <tr key={s.id} className="hover:bg-gray-50">
                <td className="px-5 py-3 font-medium text-gray-900">{s.fullName}</td>
                <td className="px-5 py-3 text-gray-500">{s.email}</td>
                <td className="px-5 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ROLE_BADGE[s.role] || 'bg-gray-100 text-gray-600'}`}>
                    {s.role}
                  </span>
                </td>
                <td className="px-5 py-3 text-gray-500">{s.Doctor?.Department?.name || '—'}</td>
                <td className="px-5 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${s.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {s.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-5 py-3 text-gray-400 text-xs">{new Date(s.createdAt).toLocaleDateString()}</td>
                <td className="px-5 py-3">
                  <button onClick={() => handleToggle(s)} className="text-gray-400 hover:text-gray-700 text-xs font-medium">
                    {s.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <Modal title={T("Add Staff Member")} onClose={() => setModal(false)}>
          <div className="space-y-4">
            {error && <p className="text-red-500 text-sm">{error}</p>}
            {[
              { key: 'fullName', label: 'Full Name *', type: 'text' },
              { key: 'email', label: 'Email *', type: 'email' },
              { key: 'password', label: 'Password *', type: 'password' },
            ].map(({ key, label, type }) => (
              <div key={key}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                <input type={type} value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none" />
              </div>
            ))}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{T("Role *")}</label>
              <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none">
                <option value="RECEPTIONIST">{T("Receptionist")}</option>
                <option value="ADMIN">{T("Admin")}</option>
              </select>
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setModal(false)} className="flex-1 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50">{T("Cancel")}</button>
              <button onClick={handleSave} disabled={saving}
                className="flex-1 py-2 bg-teal-600 text-white rounded-xl text-sm font-medium hover:bg-teal-700 disabled:opacity-50">
                {saving ? 'Creating…' : 'Create'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
