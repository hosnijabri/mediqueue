/**
 * Admin Patients Page — Full management of hospital patients:
 * - Search, view, and filter registered patients
 * - View detailed reservation history and queue tickets
 * - Add new patients and edit contact information
 * Route: /admin/patients
 */

import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../config/apiClient';
import Modal from '../../components/admin/Modal';

import { T } from '../../i18n/adminDict';
export default function AdminPatientsPage() {
  const [patients, setPatients] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1 });
  const [params] = useSearchParams(); // the header search links here with ?search=<name>
  const [search, setSearch] = useState(() => params.get('search') || '');
  const [loading, setLoading] = useState(true);

  // Modals state
  const [selectedPatient, setSelectedPatient] = useState(null); // for Details modal
  const [formModal, setFormModal] = useState(null); // 'add' | 'edit'
  const [editPatient, setEditPatient] = useState(null);
  const [form, setForm] = useState({ fullName: '', phone: '', email: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback((page = 1) => {
    setLoading(true);
    api.get(`/api/admin/patients?search=${encodeURIComponent(search)}&page=${page}&limit=20`)
      .then(r => {
        if (r.data?.success) {
          setPatients(r.data.data);
          setMeta(r.data.meta);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      load(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [load]);

  // Open Details Modal
  async function openDetails(patient) {
    try {
      const res = await api.get(`/api/admin/patients/${patient.id}`);
      if (res.data?.success) {
        setSelectedPatient(res.data.data);
      }
    } catch {
      setSelectedPatient(patient);
    }
  }

  // Open Add Modal
  function openAdd() {
    setEditPatient(null);
    setForm({ fullName: '', phone: '', email: '' });
    setError('');
    setFormModal('add');
  }

  // Open Edit Modal
  function openEdit(p) {
    setEditPatient(p);
    setForm({ fullName: p.fullName || '', phone: p.phone || '', email: p.User?.email || '' });
    setError('');
    setFormModal('edit');
  }

  // Handle Save (Add or Edit)
  async function handleSave(e) {
    e.preventDefault();
    if (!form.fullName.trim() || !form.phone.trim()) {
      setError('Full name and phone number are required.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      if (formModal === 'add') {
        await api.post('/api/admin/patients', form);
      } else {
        await api.put(`/api/admin/patients/${editPatient.id}`, {
          fullName: form.fullName,
          phone: form.phone,
        });
      }
      setFormModal(null);
      load(meta.page);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save patient.');
    } finally {
      setSaving(false);
    }
  }

  // Delete Patient
  async function handleDelete(p) {
    if (!window.confirm(`Are you sure you want to remove patient ${p.fullName}?`)) return;
    try {
      await api.delete(`/api/admin/patients/${p.id}`);
      load(meta.page);
    } catch (err) {
      alert(err.response?.data?.message || 'Cannot remove patient with active records.');
    }
  }

  return (
    <div>
      {/* ── Page Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{T("Patients Management")}</h1>
          <p className="text-sm text-gray-500 mt-1">{T("Directory of registered patients, booking history, and queue tickets")}</p>
        </div>

        <div className="flex items-center gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={T("Search by name, phone, email…")}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm w-64 focus:ring-2 focus:ring-teal-400 outline-none bg-white"
          />

          <button
            onClick={openAdd}
            className="px-4 py-2 bg-teal-600 text-white text-sm font-semibold rounded-xl hover:bg-teal-700 transition-colors shadow-sm"
          >
            {T("+ Add Patient")}
          </button>
        </div>
      </div>

      {/* ── Patients Table ── */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              {['Full Name', 'Phone', 'Email', 'Reservations', 'Queue Tickets', 'Registered', 'Actions'].map(h => (
                <th key={h} className="text-start px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr><td colSpan={7} className="text-center py-16 text-gray-400">{T("Loading patient records…")}</td></tr>
            ) : patients.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-16 text-gray-400">{search ? 'No patients found matching your search.' : 'No patients registered yet.'}</td></tr>
            ) : patients.map(p => (
              <tr key={p.id} className="hover:bg-gray-50/70 transition-colors">
                <td className="px-5 py-3.5 font-bold text-gray-900">
                  {p.fullName}
                </td>
                <td className="px-5 py-3.5 text-gray-600 font-mono text-xs">
                  {p.phone || '—'}
                </td>
                <td className="px-5 py-3.5 text-gray-500 text-xs">
                  {p.User?.email || '—'}
                </td>
                <td className="px-5 py-3.5">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700">
                    {T('{n} booked', { n: p._count?.Reservation ?? 0 })}
                  </span>
                </td>
                <td className="px-5 py-3.5">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700">
                    {T('{n} tickets', { n: p._count?.QueueTicket ?? 0 })}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-gray-400 text-xs whitespace-nowrap">
                  {new Date(p.createdAt).toLocaleDateString()}
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openDetails(p)}
                      title={T("View Medical & Reservation History")}
                      className="px-2.5 py-1 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors"
                    >
                      {T("👁️ History")}
                    </button>
                    <button
                      onClick={() => openEdit(p)}
                      className="px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      {T("✏️ Edit")}
                    </button>
                    <button
                      onClick={() => handleDelete(p)}
                      className="text-xs text-red-500 hover:text-red-700 font-medium px-1"
                    >
                      ✕
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Pagination ── */}
      {meta.total > 20 && (
        <div className="flex items-center justify-between mt-4 text-sm text-gray-500">
          <span>Showing {patients.length} of {meta.total} patients</span>
          <div className="flex gap-2">
            <button
              disabled={meta.page <= 1}
              onClick={() => load(meta.page - 1)}
              className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
            >
              {T("← Prev")}
            </button>
            <button
              disabled={meta.page * 20 >= meta.total}
              onClick={() => load(meta.page + 1)}
              className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
            >
              {T("Next →")}
            </button>
          </div>
        </div>
      )}

      {/* ── Patient Details & History Modal ── */}
      {selectedPatient && (
        <Modal
          title={`Patient Record: ${selectedPatient.fullName}`}
          onClose={() => setSelectedPatient(null)}
        >
          <div className="space-y-6">
            {/* Basic Info Header */}
            <div className="bg-gray-50 p-4 rounded-xl space-y-1 text-sm border border-gray-100">
              <div className="flex justify-between">
                <span className="text-gray-500 font-medium">{T("Phone:")}</span>
                <span className="font-mono text-gray-800">{selectedPatient.phone || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 font-medium">{T("Linked Email:")}</span>
                <span className="text-gray-800">{selectedPatient.User?.email || 'Walk-in (No account)'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 font-medium">{T("Registered Since:")}</span>
                <span className="text-gray-800">{new Date(selectedPatient.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            {/* Reservations History */}
            <div>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2">
                Reservations ({selectedPatient.Reservation?.length || 0})
              </h4>
              {!selectedPatient.Reservation || selectedPatient.Reservation.length === 0 ? (
                <p className="text-xs text-gray-400 italic">{T("No reservations booked yet.")}</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedPatient.Reservation.map((resv) => (
                    <div key={resv.id} className="p-3 border border-gray-100 rounded-xl bg-white shadow-2xs text-xs flex items-center justify-between">
                      <div>
                        <p className="font-bold text-gray-800">{resv.reference}</p>
                        <p className="text-gray-500">
                          Dr. {resv.Doctor?.User?.fullName || 'Assigned Doctor'} · {resv.Doctor?.Department?.name}
                        </p>
                        <p className="text-gray-400 text-[11px]">
                          Scheduled: {new Date(resv.scheduledAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        resv.status === 'BOOKED' ? 'bg-teal-50 text-teal-700' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {resv.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Queue Tickets History */}
            <div>
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2">
                Queue Tickets ({selectedPatient.QueueTicket?.length || 0})
              </h4>
              {!selectedPatient.QueueTicket || selectedPatient.QueueTicket.length === 0 ? (
                <p className="text-xs text-gray-400 italic">{T("No queue tickets issued yet.")}</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedPatient.QueueTicket.map((ticket) => (
                    <div key={ticket.id} className="p-3 border border-gray-100 rounded-xl bg-white shadow-2xs text-xs flex items-center justify-between">
                      <div>
                        <p className="font-extrabold text-teal-700 text-sm">Ticket #{ticket.ticketNumber}</p>
                        <p className="text-gray-500">
                          Dr. {ticket.Doctor?.User?.fullName || 'Doctor'} · {ticket.source}
                        </p>
                        <p className="text-gray-400 text-[11px]">
                          Day: {new Date(ticket.serviceDay).toLocaleDateString()}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        ticket.status === 'COMPLETED' ? 'bg-green-50 text-green-700' :
                        ticket.status === 'IN_CONSULTATION' ? 'bg-teal-50 text-teal-700' :
                        'bg-amber-50 text-amber-700'
                      }`}>
                        {ticket.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* ── Add / Edit Patient Modal ── */}
      {formModal && (
        <Modal
          title={formModal === 'add' ? 'Register New Patient' : 'Edit Patient Information'}
          onClose={() => setFormModal(null)}
        >
          <form onSubmit={handleSave} className="space-y-4">
            {error && (
              <p className="text-red-600 text-sm p-3 bg-red-50 rounded-xl">{error}</p>
            )}

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">{T("Full Name *")}</label>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder={T("Patient Full Name")}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">{T("Phone Number *")}</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+216 XX XXX XXX"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none"
              />
            </div>

            {formModal === 'add' && (
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">{T("Account Email (Optional)")}</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="patient@example.com"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-teal-400 outline-none"
                />
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFormModal(null)}
                className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                {T("Cancel")}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 bg-teal-600 text-white rounded-xl text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 transition-colors"
              >
                {saving ? 'Saving…' : formModal === 'add' ? 'Register Patient' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
