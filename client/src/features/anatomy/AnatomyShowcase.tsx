// Public homepage section: "Explore the Human Anatomy". The 3D viewer (three.js + the GLB) is lazy-loaded
// only when the section scrolls into view, so it never blocks the rest of the homepage.
import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Info, MapPin, Maximize, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import clsx from 'clsx';
import { INFO, SYSTEMS } from '../../data/anatomy.js';
import { EXTRA } from '../../data/anatomyExtra.js';
import type { Layer, Meta, SystemLayer } from './AnatomyViewer';
import StructureSearch from './StructureSearch';

const Viewer = lazy(() => import('./AnatomyViewer'));
type Lang = 'en' | 'fr' | 'ar';
type Entry = { sys: string[]; t: Record<Lang, string[]> };
const base = { ...INFO, ...EXTRA } as unknown as Record<string, Entry>;
const listed = Object.entries(base);
const systems = SYSTEMS as unknown as { id: string; c: string; n: Record<Lang, string>; d: Record<Lang, string> }[];
const LAYER_ORDER: Layer[] = ['full', 'skeleton', 'muscular', 'nervous', 'organs'];
const LAYER_SYS = { skeleton: 'skeletal', muscular: 'muscular', nervous: 'nervous', organs: 'digestive' } as const;
const ALIAS: Record<string, string> = { oesophagus: 'esophagus', left_lung: 'lungs', right_lung: 'lungs', sciatic: 'sciatic_nerve' };
const slug = (n: string) => n.toLowerCase().replace(/\(.*?\)/g, '').replace(/ (muscle|nerve)$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
type View = { sys: string[]; name: string; loc: string; desc: string; generic: boolean };

// Hand-written text for the best-known structures; every other structure shows its own name and place in the model's hierarchy.
function viewOf(m: Meta, lang: Lang, genericOrgan: string, side: string): View {
  const s = slug(m.name); const whole = s.replace(/^.*_(head|part|belly|portion)_of_/, ''); // e.g. "short head of biceps brachii" -> biceps_brachii
  const e = base[s] ?? base[ALIAS[s]] ?? base[slug(m.name + ' nerve')] ?? base[whole];
  const where = m.path.slice(-2).join(' › ');
  if (e) return { sys: e.sys, name: (whole !== s && !base[s] ? m.name : e.t[lang][0]) + side, loc: e.t[lang][1], desc: e.t[lang][2], generic: false };
  const sys = LAYER_SYS[m.layer];
  return { sys: [sys], name: m.name + side, loc: where || m.name, desc: m.layer === 'organs' ? genericOrgan : (systems.find((x) => x.id === sys)?.d[lang] ?? ''), generic: true };
}

const hasWebGL = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
};

class Boundary extends Component<{ onError: () => void; children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.bad ? null : this.props.children; }
}

function Loading() {
  const { t } = useTranslation();
  return <p className="absolute inset-0 flex items-center justify-center text-sm text-teal-100" role="status">{t('atlas.loading')}…</p>;
}

export default function AnatomyShowcase() {
  const { t, i18n } = useTranslation();
  const lang: Lang = (['fr', 'ar'] as const).find((l) => i18n.language?.startsWith(l)) ?? 'en';
  const root = useRef<HTMLDivElement>(null);
  const api = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any -- camera commands set by the viewer
  const [go, setGo] = useState(false);
  const [webgl] = useState(hasWebGL);
  const [failed, setFailed] = useState(false);
  const [layer, setLayer] = useState<Layer>('full');
  const [hovered, setHovered] = useState<Meta | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [selected, setSelected] = useState<Meta | null>(null);
  const [listPick, setListPick] = useState<string | null>(null); // no-WebGL list
  const [ready, setReady] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null); // structure chosen in the search box
  const [xrayKey, setXrayKey] = useState<string | null>(null);

  // Start loading when the section is nearly visible (data-saver users press the button instead).
  const saver = typeof navigator !== 'undefined' && (navigator as any).connection?.saveData; // eslint-disable-line @typescript-eslint/no-explicit-any
  useEffect(() => {
    const el = root.current;
    if (!el || saver || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setGo(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, [saver]);

  const onReady = useCallback(() => setReady(true), []);
  const onFocused = useCallback(() => setFocusKey(null), []);
  // A structure found by search is shown inside the whole body: everything else turns see-through (x-ray) until the visitor picks something else or resets.
  // The fly-to is sent one render after the layer switch: switching layers re-frames the camera and would otherwise cancel it.
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  useEffect(() => { if (pendingFocus) { setFocusKey(pendingFocus); setPendingFocus(null); } }, [pendingFocus]);
  const pickStructure = (l: SystemLayer, id: string) => { setLayer('full'); setXrayKey(`${l}:${id}`); setPendingFocus(`${l}:${id}`); };
  const nameOf = (n: string) => { if (lang === 'en') return undefined; const s = slug(n); return (base[s] ?? base[ALIAS[s]])?.t[lang][0]; };
  const view3d = webgl && !failed;
  const sideOf = (m: Meta) => (m.side ? ` (${t(m.side === 'l' ? 'atlas.left' : 'atlas.right')})` : '');
  const sel: View | null = selected ? viewOf(selected, lang, t('atlas.genericOrgan'), sideOf(selected))
    : listPick ? { sys: base[listPick].sys, name: base[listPick].t[lang][0], loc: base[listPick].t[lang][1], desc: base[listPick].t[lang][2], generic: false } : null;
  const hovName = hovered ? viewOf(hovered, lang, '', sideOf(hovered)).name : null;
  const sysName = (id: string) => systems.find((s) => s.id === id)?.n[lang] ?? id;
  const pill = 'px-3.5 py-1.5 rounded-full text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-teal-400';
  const tool = 'w-10 h-10 inline-flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-teal-500 backdrop-blur transition-colors focus-visible:outline-2 focus-visible:outline-teal-300';

  return (
    <section ref={root} className="py-16 lg:py-24 bg-white" aria-labelledby="atlas-title">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-bold tracking-[0.2em] uppercase text-teal-600 mb-2">{t('atlas.eyebrow')}</p>
          <h2 id="atlas-title" className="text-3xl lg:text-4xl font-extrabold text-gray-900 mb-3">{t('atlas.title')}</h2>
          <p className="text-gray-500">{t('atlas.subtitle')}</p>
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-4">
          {/* ── Viewer ── */}
          <div className="relative h-[460px] sm:h-[560px] lg:h-[640px] rounded-3xl overflow-hidden shadow-xl ring-1 ring-black/5 bg-[radial-gradient(ellipse_at_50%_35%,#134e4a_0%,#0f172a_65%,#020617_100%)]">
            {view3d && go && (
              <Boundary onError={() => setFailed(true)}>
                <Suspense fallback={<Loading />}>
                  <div className="absolute inset-0">
                    <Viewer layer={layer} xray={xrayKey !== null && selected?.key === xrayKey} hovered={hovered?.key ?? null} selected={selected?.key ?? null} apiRef={api}
                      onHover={(m, p) => { setHovered(m); if (p) setPos(p); }} onSelect={setSelected} onReady={onReady} focusKey={focusKey} onFocused={onFocused} />
                  </div>
                </Suspense>
              </Boundary>
            )}

            {view3d && !go && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center px-6">
                <Box className="w-12 h-12 text-teal-300" aria-hidden="true" />
                <button type="button" onClick={() => setGo(true)} className="px-6 py-3 rounded-full bg-teal-500 text-white font-semibold hover:bg-teal-400 transition-colors">{t('atlas.start')}</button>
              </div>
            )}

            {!view3d && (
              <div className="absolute inset-0 overflow-y-auto p-5 text-white">
                <p className="text-sm text-teal-100 mb-4">{t(failed ? 'atlas.failed' : 'atlas.noWebgl')}</p>
                {systems.filter((s) => listed.some(([, e]) => e.sys[0] === s.id)).map((s) => (
                  <div key={s.id} className="mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-1.5">{s.n[lang]}</h3>
                    <div className="flex flex-wrap gap-2">
                      {listed.filter(([, e]) => e.sys[0] === s.id).map(([id, e]) => (
                        <button key={id} type="button" onClick={() => setListPick(id)} aria-pressed={listPick === id}
                          className={clsx(pill, listPick === id ? 'bg-teal-500 text-white' : 'bg-white/10 text-slate-100 hover:bg-white/20')}>{e.t[lang][0]}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {view3d && go && ready && (
              <>
                <div role="group" aria-label={t('atlas.layers')} className="absolute top-3 inset-x-3 flex flex-wrap gap-1.5 justify-center sm:justify-start">
                  {LAYER_ORDER.map((l) => (
                    <button key={l} type="button" onClick={() => { setLayer(l); setSelected(null); setHovered(null); api.current?.reset(); }} aria-pressed={layer === l}
                      className={clsx(pill, 'backdrop-blur', layer === l ? 'bg-teal-500 text-white shadow-lg shadow-teal-900/40' : 'bg-white/10 text-slate-100 hover:bg-white/20')}>{t(`atlas.layer.${l}`)}</button>
                  ))}
                </div>
                <div className="absolute top-[3.5rem] max-sm:top-[5.6rem] inset-x-3 flex"><StructureSearch onPick={pickStructure} nameOf={nameOf} /></div>
                <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    <button type="button" className={clsx(pill, 'bg-white/10 text-white hover:bg-teal-500 backdrop-blur')} onClick={() => api.current?.view(0)}>{t('atlas.front')}</button>
                    <button type="button" className={clsx(pill, 'bg-white/10 text-white hover:bg-teal-500 backdrop-blur')} onClick={() => api.current?.view(Math.PI)}>{t('atlas.back')}</button>
                    <button type="button" className={clsx(pill, 'bg-white/10 text-white hover:bg-teal-500 backdrop-blur')} onClick={() => api.current?.view(-Math.PI / 2)}>{t('atlas.side')}</button>
                  </div>
                  <p className="hidden md:block text-xs text-slate-300">{t('atlas.hint')}</p>
                  <div className="flex gap-1.5">
                    <button type="button" className={tool} onClick={() => api.current?.zoom(0.75)} aria-label={t('atlas.zoomIn')} title={t('atlas.zoomIn')}><ZoomIn className="w-4 h-4" /></button>
                    <button type="button" className={tool} onClick={() => api.current?.zoom(1.33)} aria-label={t('atlas.zoomOut')} title={t('atlas.zoomOut')}><ZoomOut className="w-4 h-4" /></button>
                    <button type="button" className={tool} onClick={() => { api.current?.reset(); setSelected(null); }} aria-label={t('atlas.reset')} title={t('atlas.reset')}><RotateCcw className="w-4 h-4" /></button>
                  </div>
                </div>
                {hovName && (
                  <div className="pointer-events-none absolute z-10 px-2.5 py-1 rounded-md bg-slate-900/90 text-white text-xs font-semibold ring-1 ring-white/10"
                    style={{ left: Math.min(pos.x + 14, 9999), top: pos.y + 14 }}>{hovName}</div>
                )}
              </>
            )}
          </div>

          {/* ── Details ── */}
          <aside className="rounded-3xl bg-gray-50 border border-gray-100 p-6 flex flex-col" aria-live="polite">
            {sel ? (
              <div key={selected?.key ?? listPick} className="animate-[fadein_.35s_ease]">
                <p className="text-xs font-bold uppercase tracking-wider text-teal-600 mb-1">{t('atlas.system')}: {sel.sys.map(sysName).join(' · ')}</p>
                <h3 className="text-2xl font-extrabold text-gray-900 mb-2">{sel.name}</h3>
                <p className="flex items-start gap-1.5 text-sm text-gray-500 mb-4"><MapPin className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /><span><b className="font-semibold text-gray-700">{t('atlas.location')}:</b> {sel.loc}</span></p>
                <p className="text-gray-700 leading-relaxed">{sel.desc}</p>
                {sel.generic && <p className="mt-2 text-xs text-gray-400">{t('atlas.noText')}</p>}
                <button type="button" onClick={() => { setSelected(null); setListPick(null); api.current?.reset(); }} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800">
                  <Maximize className="w-4 h-4" aria-hidden="true" />{t('atlas.reset')}
                </button>
              </div>
            ) : (
              <div>
                <h3 className="text-xl font-extrabold text-gray-900 mb-2">{t('atlas.pickTitle')}</h3>
                <p className="text-gray-600 leading-relaxed">{t(view3d ? 'atlas.pick' : 'atlas.pickList')}</p>
              </div>
            )}
            <p className="mt-auto pt-6 flex gap-2 text-xs text-gray-500"><Info className="w-4 h-4 shrink-0" aria-hidden="true" />{t('atlas.edu')}</p>
          </aside>
        </div>

        <p className="mt-4 text-center text-xs text-gray-400">
          {t('atlas.credit')}{' '}
          <a className="underline hover:text-teal-600" href="https://www.z-anatomy.com" target="_blank" rel="noopener noreferrer">Z-Anatomy</a>
          {' · '}<a className="underline hover:text-teal-600" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>
          {' · '}<a className="underline hover:text-teal-600" href="https://lifesciencedb.jp/bp3d/" target="_blank" rel="noopener noreferrer">BodyParts3D</a>
        </p>
      </div>
    </section>
  );
}
