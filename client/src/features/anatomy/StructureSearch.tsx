// Search box for the 3D atlas: finds any structure (muscle, bone, nerve, organ) by its anatomical name across all four
// systems and asks the viewer to show and select it. The name lists (public/models/<layer>.json) load on first focus.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import type { SystemLayer } from './AnatomyViewer';
import { haystack, queryWords, score } from './searchTerms';

type Entry = { layer: SystemLayer; id: string; name: string; side: string; hay: { n: string; p: string } };
const LAYERS: SystemLayer[] = ['muscular', 'skeleton', 'nervous', 'organs'];
let cache: Promise<Entry[]> | null = null;
const loadIndex = () => (cache ??= Promise.all(LAYERS.map((l) => fetch(`/models/${l}.json`).then((r) => r.json()).then((items: { id: string; name: string; side: string; path: string[] }[]) =>
  items.map((i): Entry => ({ layer: l, id: i.id, name: i.name, side: i.side, hay: haystack(i.name, i.path) }))))).then((a) => a.flat()).catch((e) => { cache = null; throw e; }));

// `nameOf` gives the French/Arabic name of well-known structures (the rest keep their English/Latin model name).
export default function StructureSearch({ onPick, nameOf }: { onPick: (layer: SystemLayer, id: string, side: string) => void; nameOf?: (name: string) => string | undefined }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [index, setIndex] = useState<Entry[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const results = useMemo(() => {
    const ws = queryWords(q);
    if (!ws.length || q.trim().length < 2) return [];
    return index.map((e) => ({ e, r: score(e.hay, ws) })).filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r || a.e.name.length - b.e.name.length).slice(0, 8).map((x) => x.e);
  }, [q, index]);

  const pick = (e?: Entry) => { if (!e) return; setOpen(false); setQ(''); input.current?.blur(); onPick(e.layer, e.id, e.side); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') pick(results[active]);
    else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
  };
  const show = open && q.trim().length >= 2;

  return (
    <div ref={box} className="relative w-full sm:w-72">
      <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" aria-hidden="true" />
      <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }} onFocus={() => { setOpen(true); loadIndex().then(setIndex).catch(() => {}); }} onKeyDown={onKey}
        type="text" role="combobox" aria-expanded={show} aria-controls="atlas-search-list" aria-label={t('atlas.searchPlaceholder')} placeholder={t('atlas.searchPlaceholder')} autoComplete="off"
        className="w-full h-10 ps-9 pe-9 rounded-full bg-white/10 backdrop-blur text-sm text-white placeholder:text-slate-300 border border-white/15 focus:outline-2 focus:outline-teal-400" />
      {q && <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} aria-label={t('atlas.clearSearch')} className="absolute end-2 top-1/2 -translate-y-1/2 p-1 text-slate-300 hover:text-white"><X className="w-4 h-4" /></button>}
      {show && (
        <ul id="atlas-search-list" role="listbox" className="absolute start-0 top-12 z-20 w-full rounded-xl bg-slate-900/95 backdrop-blur ring-1 ring-white/15 shadow-xl overflow-hidden py-1">
          {results.length === 0 && <li className="px-4 py-3 text-sm text-slate-300">{t('atlas.noMatch')}</li>}
          {results.map((e, i) => (
            <li key={`${e.layer}-${e.id}`} role="option" aria-selected={i === active}>
              <button type="button" onMouseEnter={() => setActive(i)} onClick={() => pick(e)} className={`w-full flex items-center gap-2 px-3 py-2 text-start text-sm ${i === active ? 'bg-white/10' : ''}`}>
                <span className="flex-1 min-w-0 truncate text-white">{nameOf?.(e.name) ?? e.name}{e.side ? ` (${t(e.side === 'l' ? 'atlas.left' : 'atlas.right')})` : ''}</span>
                <span className="text-[10px] uppercase tracking-wide text-teal-300">{t(`atlas.layer.${e.layer}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
