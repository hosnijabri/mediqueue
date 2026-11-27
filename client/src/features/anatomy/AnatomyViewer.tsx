// 3D viewer. One GLB per body system (public/models/<layer>.glb, derived from Z-Anatomy, see ATTRIBUTION.txt) is loaded only when
// that system is shown. Node names are "o<N>"; <layer>.json maps each one to its anatomical name and place in the model's hierarchy.
import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF, useProgress } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

export type SystemLayer = 'skeleton' | 'muscular' | 'nervous' | 'organs';
export type Layer = 'full' | SystemLayer;
export type Meta = { key: string; layer: SystemLayer; name: string; side: string; path: string[]; mats: string[]; kind: string };
type Item = { id: string; name: string; side: string; path: string[]; mats: string[]; kind: string };
export type Api = { view: (az: number) => void; reset: () => void; zoom: (f: number) => void; focus: (c: THREE.Vector3, size: number) => void };

const url = (l: string, ext: string) => `/models/${l}.${ext}`;
const TARGET = new THREE.Vector3(0, 0.84, 0);
const DEFAULT_DIST = 3.55;
const HOME: Record<string, { y: number; dist: number }> = { full: { y: 0.84, dist: 3.55 }, skeleton: { y: 0.84, dist: 3.55 }, muscular: { y: 0.84, dist: 3.55 }, nervous: { y: 0.84, dist: 3.55 }, organs: { y: 1.2, dist: 1.9 } };
const MESH_RAYCAST = THREE.Mesh.prototype.raycast;
const NO_HIT = () => {}; // x-rayed parts are see-through, so they cannot be hovered or clicked
// Full anatomy is a cutaway: muscles are removed on one half of the body so the skeleton, nerves and organs underneath are visible.
const CUT = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);

// ── manifests (Suspense-friendly) ──
const manifests = new Map<string, { p: Promise<void>; v?: Item[] }>();
function useManifest(layer: string): Item[] {
  let e = manifests.get(layer);
  if (!e) {
    const entry: { p: Promise<void>; v?: Item[] } = { p: Promise.resolve() };
    entry.p = fetch(url(layer, 'json')).then((r) => r.json()).then((v) => { entry.v = v; });
    manifests.set(layer, entry); e = entry;
  }
  if (!e.v) throw e.p;
  return e.v;
}

// ── natural colours (Z-Anatomy's own colours do not survive the export, so they are assigned per structure type) ──
const hash = (t: string) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return Math.abs(h % 1000) / 1000; };
const TENDON = /tendon|aponeurosis|retinaculum|fascia|raphe|linea alba|ligament|septum|tendinous/i;
function colorOf(layer: SystemLayer, it: Item, matName: string): THREE.Color {
  const n = it.name;
  if (layer === 'muscular') {
    if (/^(Tendon|Fascia|Ligament|Cartilage)/.test(matName) || TENDON.test(n)) return new THREE.Color('#e8d8c0');
    return new THREE.Color('#bf4f3e').offsetHSL((hash(n) - 0.5) * 0.02, (hash(n + 's') - 0.5) * 0.14, (hash(n + 'l') - 0.5) * 0.1);
  }
  if (layer === 'skeleton') return new THREE.Color(/^Cartilage/.test(matName) ? '#bcd6dc' : /teeth|tooth|dent/i.test(n) ? '#f6f1e4' : '#e5d9c0').offsetHSL(0, 0, (hash(n) - 0.5) * 0.04);
  if (layer === 'nervous') {
    if (it.kind === 'CURVE') return new THREE.Color('#ecd890');
    if (/spinal cord|horn|funiculus|conus|filum|root/i.test(n)) return new THREE.Color('#efe5cf');
    if (/cerebell/i.test(n)) return new THREE.Color('#c79a8e');
    return new THREE.Color('#d8aca6').offsetHSL(0, 0, (hash(n) - 0.5) * 0.05);
  }
  const rules: [RegExp, string][] = [[/bronch|trachea|epiglottis|pharynx|larynx/i, '#a6c9d8'], [/lung/i, '#e6a1a1'], [/liver/i, '#7a3f2a'], [/gallbladder|bile/i, '#6c9a4b'], [/stomach|oesophagus/i, '#d98c78'],
    [/pancrea/i, '#e5b97f'], [/spleen/i, '#7d2c47'], [/thymus/i, '#e3c9a0'], [/atrium|ventric|heart|aort|cardiac|coronary/i, '#b5283a'], [/gland|thyroid|hypophysis|adrenal/i, '#e7c34a'], [/tongue|uvula|gingiva/i, '#c85c5c'],
    [/duoden|jejun|ileum|intestin|colon|append|taenia|rect/i, '#e2a48c']];
  return new THREE.Color(rules.find(([r]) => r.test(n))?.[1] ?? '#d29a8b');
}

type Part = { rkey: string; key: string; item: Item; layer: SystemLayer; geometry: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; position: THREE.Vector3; scale: THREE.Vector3; center: THREE.Vector3; size: number };
const toMeta = (p: Part): Meta => ({ key: p.key, layer: p.layer, name: p.item.name, side: p.item.side, path: p.item.path, mats: p.item.mats, kind: p.item.kind });

function LayerModel({ layer, cutaway, xray, hovered, selected, onHover, onSelect, apiRef, onReady, focusKey, onFocused }: {
  layer: SystemLayer; cutaway: boolean; xray: boolean; hovered: string | null; selected: string | null; apiRef: MutableRefObject<Api | null>;
  onHover: (m: Meta | null, e?: ThreeEvent<PointerEvent>) => void; onSelect: (m: Meta | null) => void; onReady: () => void;
  focusKey: string | null; onFocused: () => void;
}) {
  const { scene } = useGLTF(url(layer, 'glb'), false); // meshopt: the decoder is bundled with three, nothing is fetched from a CDN
  const items = useManifest(layer);
  const clip = cutaway && layer === 'muscular';
  const parts = useMemo<Part[]>(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    const out: Part[] = []; const unions = new Map<string, THREE.Box3>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh; const item = byId.get(m.name);
      if (!m.isMesh || !item) return;
      m.geometry.computeBoundingBox();
      m.updateWorldMatrix(true, false);
      const box = (m.geometry.boundingBox as THREE.Box3).clone().applyMatrix4(m.matrixWorld);
      const matName = (m.material as THREE.Material).name;
      const mat = new THREE.MeshStandardMaterial({ color: colorOf(layer, item, matName), roughness: layer === 'muscular' ? 0.42 : 0.55, metalness: 0.03, side: THREE.DoubleSide });
      const key = `${layer}:${item.id}`; unions.set(key, (unions.get(key) ?? new THREE.Box3()).union(box));
      out.push({ rkey: `${key}#${out.length}`, key, item, layer, geometry: m.geometry, mat, position: m.position.clone(), scale: m.scale.clone(), center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()).length() });
    });
    for (const p of out) { const u = unions.get(p.key) as THREE.Box3; u.getCenter(p.center); p.size = u.getSize(new THREE.Vector3()).length(); } // a muscle's belly + tendon focus as one
    return out;
  }, [scene, items, layer]);

  useEffect(() => { onReady(); return () => parts.forEach((p) => p.mat.dispose()); }, [parts, onReady]);
  // A structure picked from the search box: select it and fly the camera to it once its system has loaded.
  useEffect(() => {
    if (!focusKey) return;
    const p = parts.find((x) => x.key === focusKey);
    if (!p) return;
    onSelect(toMeta(p)); apiRef.current?.focus(p.center, p.size); onFocused();
  }, [focusKey, parts, onSelect, apiRef, onFocused]);
  // X-ray: the picked structure stays solid (and is never cut away), everything else turns see-through so it can be found inside the body.
  useEffect(() => {
    for (const p of parts) {
      const fade = xray && p.key !== selected;
      p.mat.clippingPlanes = clip && !(xray && p.key === selected) ? [CUT] : null;
      const top = xray && p.key === selected; // drawn last and through the faded body, so it can always be seen
      p.mat.transparent = fade || top; p.mat.opacity = fade ? 0.1 : 1; p.mat.depthWrite = !fade && !top; p.mat.depthTest = !top;
      p.mat.needsUpdate = true;
    }
  }, [parts, clip, xray, selected]);
  const accent = useMemo(() => new THREE.Color('#2dd4bf'), []);
  useEffect(() => {
    for (const p of parts) { p.mat.emissive.copy(p.mat.color).lerp(accent, 0.4); p.mat.emissiveIntensity = p.key === selected ? 0.55 : p.key === hovered ? 0.3 : 0; }
  }, [parts, hovered, selected, accent]);

  // Raycasting ignores clipping planes, so in the cutaway muscles are only pickable where they are still drawn.
  const clippedRaycast = useMemo(() => function (this: THREE.Mesh, rc: THREE.Raycaster, hits: THREE.Intersection[]) {
    const tmp: THREE.Intersection[] = []; MESH_RAYCAST.call(this, rc, tmp); for (const h of tmp) if (h.point.x < 0) hits.push(h);
  }, []);

  return (
    <group>
      {parts.map((p) => (
        <mesh key={p.rkey} geometry={p.geometry} material={p.mat} position={p.position} scale={p.scale} renderOrder={xray && p.key === selected ? 10 : 0} raycast={xray && p.key !== selected ? NO_HIT : clip ? clippedRaycast : MESH_RAYCAST}
          onPointerOver={(e) => { e.stopPropagation(); onHover(toMeta(p), e); }}
          onPointerMove={(e) => { e.stopPropagation(); onHover(toMeta(p), e); }}
          onPointerOut={() => onHover(null)}
          onClick={(e) => { e.stopPropagation(); onSelect(toMeta(p)); apiRef.current?.focus(p.center, p.size); }} />
      ))}
    </group>
  );
}

function Rig({ apiRef, layer }: { apiRef: MutableRefObject<Api | null>; layer: string }) {
  const home = useRef(HOME[layer]);
  home.current = HOME[layer];
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const goal = useRef<{ az: number; phi: number; dist: number; target: THREE.Vector3 } | null>(null);
  const tmp = useMemo(() => ({ s: new THREE.Spherical(), v: new THREE.Vector3() }), []);

  useEffect(() => {
    if (!controls) return;
    const stop = () => { goal.current = null; }; // the visitor took over
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, [controls]);

  useEffect(() => {
    if (!controls) return;
    const now = () => { tmp.s.setFromVector3(tmp.v.copy(camera.position).sub(controls.target)); return { az: tmp.s.theta, phi: tmp.s.phi, dist: tmp.s.radius, target: controls.target.clone() }; };
    apiRef.current = {
      view: (az) => { goal.current = { ...now(), az, phi: Math.PI / 2 - 0.08 }; },
      reset: () => { goal.current = { az: 0, phi: Math.PI / 2 - 0.08, dist: home.current.dist, target: new THREE.Vector3(0, home.current.y, 0) }; },
      zoom: (f) => { const n = now(); goal.current = { ...n, dist: THREE.MathUtils.clamp(n.dist * f, controls.minDistance, controls.maxDistance) }; },
      focus: (c, size) => { goal.current = { ...now(), dist: THREE.MathUtils.clamp(size * 2.8, 0.7, 2.6), target: c.clone() }; },
    };
    return () => { apiRef.current = null; };
  }, [controls, camera, apiRef, tmp]);

  // switching system re-frames the body (the organs are small, the others show the whole body)
  useEffect(() => {
    if (!controls) return;
    tmp.s.setFromVector3(tmp.v.copy(camera.position).sub(controls.target));
    goal.current = { az: tmp.s.theta, phi: Math.PI / 2 - 0.08, dist: HOME[layer].dist, target: new THREE.Vector3(0, HOME[layer].y, 0) };
  }, [layer, controls, camera, tmp]);

  useFrame((_, dt) => {
    const g = goal.current;
    if (!g || !controls) return;
    const k = 1 - Math.exp(-6 * Math.min(dt, 0.05));
    controls.target.lerp(g.target, k);
    tmp.s.setFromVector3(tmp.v.copy(camera.position).sub(controls.target));
    const d = Math.atan2(Math.sin(g.az - tmp.s.theta), Math.cos(g.az - tmp.s.theta)); // shortest way round
    tmp.s.theta += d * k; tmp.s.phi += (g.phi - tmp.s.phi) * k; tmp.s.radius += (g.dist - tmp.s.radius) * k;
    camera.position.copy(controls.target).add(tmp.v.setFromSpherical(tmp.s));
    controls.update();
    if (Math.abs(d) < 0.003 && Math.abs(g.phi - tmp.s.phi) < 0.003 && Math.abs(g.dist - tmp.s.radius) < 0.005 && controls.target.distanceTo(g.target) < 0.003) goal.current = null;
  });
  return null;
}

function Progress() {
  const { t } = useTranslation();
  const { progress, active } = useProgress();
  if (!active) return null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-teal-100 pointer-events-none" role="status">
      <div className="w-48 h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-teal-400 transition-all duration-300" style={{ width: `${Math.max(6, progress)}%` }} /></div>
      <p className="text-sm">{t('atlas.loading')} {Math.round(progress)}%</p>
    </div>
  );
}

export default function AnatomyViewer({ layer, xray, hovered, selected, onHover, onSelect, apiRef, onReady, focusKey, onFocused }: {
  layer: Layer; xray: boolean; hovered: string | null; selected: string | null; apiRef: MutableRefObject<Api | null>; focusKey: string | null; onFocused: () => void;
  onHover: (m: Meta | null, pos?: { x: number; y: number }) => void; onSelect: (m: Meta | null) => void; onReady: () => void;
}) {
  const shown: SystemLayer[] = layer === 'full' ? ['skeleton', 'organs', 'nervous', 'muscular'] : [layer];
  return (
    <>
      <Progress />
      <Canvas camera={{ position: [0, 1.0, DEFAULT_DIST], fov: 32, near: 0.05, far: 30 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => { gl.localClippingEnabled = true; }} onPointerMissed={() => onSelect(null)} style={{ touchAction: 'none' }}>
        <hemisphereLight args={['#f1fffc', '#3b4556', 1.5]} />
        <directionalLight position={[2.5, 3.5, 3]} intensity={2.6} />
        <directionalLight position={[-2.5, 2.5, -3]} intensity={2.2} />
        {shown.map((l) => (
          <Suspense key={l} fallback={null}>
            <LayerModel layer={l} cutaway={layer === 'full'} xray={xray} hovered={hovered} selected={selected} apiRef={apiRef} onReady={onReady} onSelect={onSelect} focusKey={focusKey} onFocused={onFocused}
              onHover={(m, e) => onHover(m, e ? { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY } : undefined)} />
          </Suspense>
        ))}
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} target={TARGET} minDistance={0.3} maxDistance={5} enablePan={false} rotateSpeed={0.8} zoomSpeed={0.8} />
        <Rig apiRef={apiRef} layer={layer} />
      </Canvas>
    </>
  );
}
