/**
 * Header search: patients (server search), doctors and departments (filtered from the admin lists).
 * "/" or Ctrl/Cmd+K focuses it; arrows + Enter pick a result.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, User, Stethoscope, Building2 } from 'lucide-react';
import api from '../../config/apiClient';
import { T } from '../../i18n/adminDict';

const ICON = { patient: User, doctor: Stethoscope, department: Building2 };
const lists = { doctors: null, departments: null }; // loaded once per session

export default function GlobalSearch() {
  const navigate = useNavigate();
  const input = useRef(null);
  const box = useRef(null);
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); input.current?.focus(); }
    };
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey); document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);

  useEffect(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) { setItems([]); return; }
    let stale = false;
    const t = setTimeout(async () => {
      try {
        if (!lists.doctors) {
          const [d, dep] = await Promise.all([api.get('/api/admin/doctors'), api.get('/api/admin/departments')]);
          lists.doctors = d.data.data || []; lists.departments = dep.data.data || [];
        }
        const p = await api.get(`/api/admin/patients?search=${encodeURIComponent(q.trim())}&limit=5`);
        if (stale) return;
        const has = (...v) => v.some((x) => x && String(x).toLowerCase().includes(term));
        setItems([
          ...(p.data.data || []).slice(0, 5).map((x) => ({ type: 'patient', label: x.fullName, sub: x.User?.email || x.phone, to: `/admin/patients?search=${encodeURIComponent(x.fullName)}` })),
          ...lists.doctors.filter((x) => has(x.User?.fullName, x.specialty, x.Department?.name)).slice(0, 4).map((x) => ({ type: 'doctor', label: x.User?.fullName, sub: x.specialty || x.Department?.name, to: '/admin/doctors' })),
          ...lists.departments.filter((x) => has(x.name)).slice(0, 3).map((x) => ({ type: 'department', label: x.name, sub: '', to: '/admin/departments' })),
        ]);
        setActive(0);
      } catch { if (!stale) setItems([]); }
    }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [q]);

  const go = (it) => { if (!it) return; setOpen(false); setQ(''); input.current?.blur(); navigate(it.to); };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') go(items[active]);
    else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
  };
  const showList = open && q.trim().length >= 2;

  return (
    <div className="relative hidden md:block w-80" ref={box}>
      <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[var(--cp-muted)]" aria-hidden="true" />
      <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
        type="search" role="combobox" aria-expanded={showList} aria-controls="global-search-list" aria-label={T('Search patients, doctors…')} placeholder={T('Search patients, doctors…')}
        className="w-full h-9 ps-9 pe-3 text-sm" />
      {showList && (
        <ul id="global-search-list" role="listbox" className="absolute start-0 top-11 z-40 w-full rounded-xl border border-[var(--cp-line)] bg-[var(--cp-card)] shadow-lg overflow-hidden py-1" style={{ animation: 'cp-pop .18s ease-out' }}>
          {items.length === 0 && <li className="px-4 py-3 text-sm text-[var(--cp-muted)]">{T('No results')}</li>}
          {items.map((it, i) => {
            const Icon = ICON[it.type];
            return (
              <li key={`${it.type}-${i}`} role="option" aria-selected={i === active}>
                <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(it)}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-start text-sm ${i === active ? 'bg-[var(--cp-elev)]' : ''}`}>
                  <Icon className="w-4 h-4 shrink-0 text-[var(--cp-secondary)]" aria-hidden="true" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[var(--cp-text)]">{it.label}</span>{it.sub && <span className="block truncate text-xs text-[var(--cp-muted)]">{it.sub}</span>}</span>
                  <span className="text-[10px] uppercase tracking-wide text-[var(--cp-muted)]">{T(it.type === 'patient' ? 'Patients' : it.type === 'doctor' ? 'Doctors' : 'Departments')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
