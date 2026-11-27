/**
 * Admin Activity Logs Page — Paginated log of all admin actions.
 * Route: /admin/logs
 */

import { useEffect, useState } from 'react';
import api from '../../config/apiClient';

import { T } from '../../i18n/adminDict';
export default function AdminActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1 });
  const [loading, setLoading] = useState(true);

  function load(page = 1) {
    setLoading(true);
    api.get(`/api/admin/activity-logs?page=${page}&limit=30`)
      .then(r => {
        setLogs(r.data.data);
        setMeta(r.data.meta);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }

  useEffect(() => load(1), []);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{T("Activity Logs")}</h1>
        <p className="text-sm text-gray-500 mt-1">{T("All administrative actions with timestamps")}</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              {['Time', 'Actor', 'Action', 'Entity', 'Details'].map(h => (
                <th key={h} className="text-start px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">{T(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr><td colSpan={5} className="text-center py-12 text-gray-400">{T("Loading…")}</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-12 text-gray-400">{T("No activity logs yet.")}</td></tr>
            ) : logs.map(log => (
              <tr key={log.id} className="hover:bg-gray-50">
                <td className="px-5 py-3 text-xs text-gray-400 whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleString()}
                </td>
                <td className="px-5 py-3">
                  <div className="font-medium text-gray-800 text-xs">{log.Actor?.fullName}</div>
                  <div className="text-gray-400 text-xs">{log.Actor?.role}</div>
                </td>
                <td className="px-5 py-3">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-teal-50 text-teal-700">
                    {log.action.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="px-5 py-3 text-xs text-gray-500">
                  {log.entityType ? `${log.entityType} ${log.entityId?.slice(0, 8)}…` : '—'}
                </td>
                <td className="px-5 py-3 text-xs text-gray-400 max-w-xs truncate">
                  {log.details ? JSON.stringify(log.details) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {meta.total > 30 && (
        <div className="flex items-center justify-between mt-4 text-sm text-gray-500">
          <span>Showing {logs.length} of {meta.total} logs</span>
          <div className="flex gap-2">
            <button disabled={meta.page <= 1} onClick={() => load(meta.page - 1)}
              className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50">{T("← Prev")}</button>
            <button disabled={meta.page * 30 >= meta.total} onClick={() => load(meta.page + 1)}
              className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50">{T("Next →")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
