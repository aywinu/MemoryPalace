import { Component, createContext, memo, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { compileCached, evalScalar, LIMITS, type Scope, type SceneNode, type SceneState } from '@memory-palace/ar-engine';
import { curvePoints, softSprite, surfaceGeometry, toColor, tubeFromPoints, unitArrowGeometry } from './geometry';

/** Turns the canonical SceneState into live Three.js objects. No AI-authored code is ever executed:
 *  every dynamic value goes through the whitelisted expression evaluator. */

export interface SimClock { time: number; speed: number; paused: boolean }

interface Ctx { state: SceneState; clock: SimClock; scope: Scope; registry: Map<string, THREE.Object3D>; children: Map<string | undefined, string[]> }
const RenderCtx = createContext<Ctx | null>(null);
const IndexCtx = createContext<{ i: number; n: number }>({ i: 0, n: 1 });
/** drei <Html> distanceFactor; world-anchored scenes are scaled down, so labels need a proportional factor. */
export const LabelScaleCtx = createContext(9);

const D2R = Math.PI / 180;
const ease = (x: number) => { const t = Math.min(Math.max(x, 0), 1); return t * t * (3 - 2 * t); };
const backOut = (x: number) => { const t = Math.min(Math.max(x, 0), 1) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };

export function SceneView({ state, clock }: { state: SceneState; clock: SimClock }) {
  const registry = useMemo(() => new Map<string, THREE.Object3D>(), []);
  const scope = useMemo<Scope>(() => ({ time: 0, i: 0, n: 1 }), []);
  const children = useMemo(() => {
    const m = new Map<string | undefined, string[]>();
    for (const id of state.order) { const p = state.nodes[id]?.parent; m.set(p, [...(m.get(p) ?? []), id]); }
    return m;
  }, [state.order, state.nodes]);
  // parameters → scope (kept in sync every render; values are plain numbers)
  for (const [id, p] of Object.entries(state.parameters)) scope[id] = p.value;
  const ctx = useMemo<Ctx>(() => ({ state, clock, scope, registry, children }), [state, clock, scope, registry, children]);

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1);
    if (!clock.paused) clock.time += d * clock.speed;
    scope.time = clock.time;
  }, -10);

  return (
    <RenderCtx.Provider value={ctx}>
      <SceneLights state={state} />
      {(children.get(undefined) ?? []).map((id) => <NodeView key={id} id={id} />)}
    </RenderCtx.Provider>
  );
}

function SceneLights({ state }: { state: SceneState }) {
  return (
    <>
      {state.lights?.map((l, i) => l.type === 'ambient'
        ? <ambientLight key={i} color={toColor(l.color, '#ffffff')} intensity={l.intensity ?? 0.5} />
        : l.type === 'directional'
          ? <directionalLight key={i} color={toColor(l.color, '#ffffff')} intensity={l.intensity ?? 1} position={l.position ?? [4, 6, 4]} />
          : <pointLight key={i} color={toColor(l.color, '#ffffff')} intensity={(l.intensity ?? 20)} position={l.position ?? [0, 3, 0]} distance={30} />)}
    </>
  );
}

const NodeView = memo(function NodeView({ id }: { id: string }) {
  const ctx = useContext(RenderCtx)!;
  const node = ctx.state.nodes[id];
  const parentIdx = useContext(IndexCtx);
  if (!node) return null;
  const count = node.repeat?.count ?? 1;
  if (count === 1 && !node.repeat) return <NodeBoundary id={id}><NodeInstance node={node} index={parentIdx.i} count={parentIdx.n} /></NodeBoundary>;
  return <NodeBoundary id={id}>{Array.from({ length: count }, (_, i) => <NodeInstance key={i} node={node} index={i} count={count} />)}</NodeBoundary>;
});

function vec3(v: unknown, scope: Scope, def: [number, number, number], out: THREE.Vector3): THREE.Vector3 {
  if (Array.isArray(v)) return out.set(evalScalar(v[0], scope, def[0]), evalScalar(v[1], scope, def[1]), evalScalar(v[2], scope, def[2]));
  if (v === undefined) return out.set(...def);
  const s = evalScalar(v as number | string, scope, def[0]);
  return out.set(s, s, s);
}

const usesTime = (src: unknown): boolean => {
  if (typeof src !== 'string') return false;
  try { return compileCached(src).vars.includes('time'); } catch { return false; }
};
/** True if any expression of the given spec (x/y/z formulas) or the node's scalar fields depends on `time`. */
function isDynamic(node: SceneNode, spec?: { x?: string; y?: string; z?: string }): boolean {
  if (spec && (usesTime(spec.x) || usesTime(spec.y) || usesTime(spec.z))) return true;
  const fields: unknown[] = [node.drawProgress, node.opacity, node.radius, node.height, node.tube, node.colorMix];
  return fields.some(usesTime);
}

class NodeBoundary extends Component<{ id: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.warn(`[ar] node "${this.props.id}" failed to render and was skipped:`, error.message); }
  render() { return this.state.failed ? null : this.props.children; }
}

const NodeInstance = memo(function NodeInstance({ node, index, count }: { node: SceneNode; index: number; count: number }) {
  const ctx = useContext(RenderCtx)!;
  const { clock, scope, registry, state } = ctx;
  const group = useRef<THREE.Group>(null);
  const birth = useRef<number | null>(null);
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), r: new THREE.Vector3(), s: new THREE.Vector3() }), []);
  const kids = ctx.children.get(node.id) ?? [];
  const idx = useMemo(() => ({ i: index, n: count }), [index, count]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: toColor(node.color), roughness: node.roughness ?? 0.35, metalness: node.metalness ?? 0.1, transparent: true, side: THREE.DoubleSide, wireframe: node.wireframe ?? false }), [node.wireframe]);
  useEffect(() => () => material.dispose(), [material]);
  const colorA = useMemo(() => toColor(node.color), [node.color]);
  const colorB = useMemo(() => (node.colorTo ? toColor(node.colorTo) : null), [node.colorTo]);
  const emissiveBase = useMemo(() => (node.emissive ? toColor(node.emissive) : null), [node.emissive]);
  const hi = useRef(0);

  useEffect(() => {
    if (index === 0 && group.current) registry.set(node.id, group.current);
    return () => { if (index === 0 && registry.get(node.id) === group.current) registry.delete(node.id); };
  }, [node.id, index, registry]);

  useFrame(() => {
    const g = group.current; if (!g) return;
    if (birth.current === null) birth.current = clock.time;
    const t = clock.time, age = t - birth.current;
    scope.i = index; scope.n = count; scope.time = t;
    const p = vec3(node.position, scope, [0, 0, 0], tmp.p);
    const r = vec3(node.rotation, scope, [0, 0, 0], tmp.r).multiplyScalar(D2R);
    const s = vec3(node.scale, scope, [1, 1, 1], tmp.s);
    let opacity = Math.min(Math.max(evalScalar(node.opacity, scope, 1), 0), 1);
    let visible = node.visible !== false;
    let appear = 1;

    for (const a of node.animations ?? []) {
      const delay = a.delay ?? 0;
      const ax = (a.axis ?? 'y');
      switch (a.type) {
        case 'spin': if (t >= delay) r[ax] += (a.speed ?? 45) * D2R * (t - delay); break;
        case 'orbit': {
          const ang = ((a.speed ?? 45) * (t - delay) + (a.phase ?? 0)) * D2R, rad = a.radius ?? 1, c = a.center ?? [0, 0, 0];
          const co = Math.cos(ang) * rad, si = Math.sin(ang) * rad;
          if (ax === 'y') p.add(new THREE.Vector3(c[0] + co, c[1], c[2] + si)); else if (ax === 'x') p.add(new THREE.Vector3(c[0], c[1] + co, c[2] + si)); else p.add(new THREE.Vector3(c[0] + co, c[1] + si, c[2]));
          break;
        }
        case 'oscillate': {
          const d = (a.amplitude ?? 0.5) * Math.sin(2 * Math.PI * (a.frequency ?? 0.5) * t + (a.phase ?? 0) * D2R);
          const prop = a.prop ?? 'position';
          if (prop === 'position') p[ax] += d; else if (prop === 'rotation') r[ax] += d * D2R; else s[ax] *= 1 + d;
          break;
        }
        case 'pulse': s.multiplyScalar(1 + (a.amplitude ?? 0.15) * Math.sin(2 * Math.PI * (a.frequency ?? 1) * t)); break;
        case 'appear': case 'disappear': {
          const k = ease((age - delay) / (a.duration ?? 0.8));
          const f = a.type === 'appear' ? k : 1 - k;
          const mode = a.from ?? 'scale';
          if (mode === 'scale') appear *= f; else if (mode === 'fade') opacity *= f; else { const o = a.offset ?? [0, 2, 0]; p.x += o[0] * (1 - f); p.y += o[1] * (1 - f); p.z += o[2] * (1 - f); opacity *= f; }
          if (f <= 0.001) visible = false;
          break;
        }
        case 'path': {
          const pts = a.points; if (!pts || pts.length < 2) break;
          const dur = a.duration ?? 4; let u = Math.max(age - delay, 0) / dur; u = a.loop === false ? Math.min(u, 1) : u % 1;
          const seg = u * (pts.length - 1), k = Math.min(Math.floor(seg), pts.length - 2), f = seg - k;
          p.add(new THREE.Vector3(pts[k]![0] + (pts[k + 1]![0] - pts[k]![0]) * f, pts[k]![1] + (pts[k + 1]![1] - pts[k]![1]) * f, pts[k]![2] + (pts[k + 1]![2] - pts[k]![2]) * f));
          break;
        }
        case 'blink': opacity *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (a.frequency ?? 1) * t)); break;
      }
    }
    // Soft pop-in for every new object (incremental rendering feel)
    const pop = backOut(age / 0.55);
    g.visible = visible && age >= 0;
    g.position.copy(p); g.rotation.set(r.x, r.y, r.z);
    g.scale.copy(s).multiplyScalar(Math.max(appear * pop, 0.0001));

    // material
    const hlColor = state.highlights[node.id];
    const target = hlColor ? 1 : 0;
    hi.current += (target - hi.current) * 0.15;
    material.opacity = opacity * (1 - 0.0 * hi.current);
    material.depthWrite = opacity > 0.98;
    const mix = colorB ? Math.min(Math.max(evalScalar(node.colorMix, scope, 0), 0), 1) : 0;
    material.color.copy(colorA); if (colorB) material.color.lerp(colorB, mix);
    const ei = evalScalar(node.emissiveIntensity, scope, emissiveBase ? 0.6 : 0.08);
    if (hi.current > 0.01) {
      material.emissive.copy(toColor(hlColor ?? '#ffd24a')); material.emissiveIntensity = (0.5 + 0.35 * Math.sin(t * 5)) * hi.current + ei * (1 - hi.current);
    } else {
      if (emissiveBase) material.emissive.copy(emissiveBase); else material.emissive.copy(material.color);
      material.emissiveIntensity = ei;
    }
  });

  const body = <NodeBody node={node} material={material} index={index} count={count} />;
  const label = node.label && !state.labelsHidden ? <Label text={node.label.text} offset={node.label.offset ?? [0, 0.7, 0]} size={node.label.size ?? 0.3} color={node.label.color} /> : null;
  return (
    <IndexCtx.Provider value={idx}>
      <group ref={group} visible={false}>
        {body}
        {label}
        {kids.map((id) => <NodeView key={id} id={id} />)}
      </group>
    </IndexCtx.Provider>
  );
});

function richText(s: string): ReactNode[] {
  return s.split(/(_\{[^}]*\}|\^\{[^}]*\})/).map((part, i) => part.startsWith('_{') ? <sub key={i}>{part.slice(2, -1)}</sub> : part.startsWith('^{') ? <sup key={i}>{part.slice(2, -1)}</sup> : <span key={i}>{part}</span>);
}

function Label({ text, offset, size, color }: { text: string; offset: [number, number, number]; size: number; color?: string | undefined }) {
  return (
    <Html position={offset} center distanceFactor={useContext(LabelScaleCtx)} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
      <div className="ar-label" style={{ fontSize: `${Math.round(size * 70)}px`, ...(color ? { color: toColor(color).getStyle() } : {}) }}>{richText(text)}</div>
    </Html>
  );
}

function useDisposable<T extends { dispose(): void }>(obj: T) { useEffect(() => () => obj.dispose(), [obj]); }

function NodeBody({ node, material, index, count }: { node: SceneNode; material: THREE.MeshStandardMaterial; index: number; count: number }) {
  const { scope } = useContext(RenderCtx)!;
  scope.i = index; scope.n = count;
  const num = (v: number | string | undefined, d: number) => evalScalar(v, scope, d);
  const sizeVec = (): [number, number, number] => Array.isArray(node.size) ? [num(node.size[0], 1), num(node.size[1], 1), num(node.size[2], 1)] : (() => { const s = num(node.size as number | string | undefined, 1); return [s, s, s]; })();
  switch (node.kind) {
    case 'group': return null;
    case 'sphere': return <mesh material={material}><sphereGeometry args={[num(node.radius, 0.5), 32, 24]} /></mesh>;
    case 'box': { const s = sizeVec(); return <mesh material={material}><boxGeometry args={s} /></mesh>; }
    case 'cylinder': return <mesh material={material}><cylinderGeometry args={[num(node.radiusTop ?? node.radius, 0.4), num(node.radiusBottom ?? node.radius, 0.4), num(node.height, 1), 32]} /></mesh>;
    case 'cone': return <mesh material={material}><coneGeometry args={[num(node.radius, 0.4), num(node.height, 1), 32]} /></mesh>;
    case 'torus': return <mesh material={material}><torusGeometry args={[num(node.radius, 0.6), num(node.tube, 0.12), 16, 48]} /></mesh>;
    case 'capsule': return <mesh material={material}><capsuleGeometry args={[num(node.radius, 0.25), num(node.height, 0.6), 8, 16]} /></mesh>;
    case 'plane': { const s = Array.isArray(node.size) ? [num(node.size[0], 2), num(node.size[1], 2)] : [num(node.size as number | undefined, 2), num(node.size as number | undefined, 2)]; return <mesh material={material}><planeGeometry args={[s[0]!, s[1]!]} /></mesh>; }
    case 'ring': return <mesh material={material}><ringGeometry args={[num(node.radiusBottom, 0.6), num(node.radiusTop ?? node.radius, 1), 64]} /></mesh>;
    case 'line': case 'curve': return <PolyTube node={node} material={material} />;
    case 'surface': return <SurfaceMesh node={node} material={material} />;
    case 'arrow': return <ArrowBody node={node} material={material} />;
    case 'link': return <LinkBody node={node} material={material} />;
    case 'vectorField': return <FieldBody node={node} />;
    case 'particles': return <ParticleBody node={node} />;
    case 'text': return <Label text={node.text ?? ''} offset={[0, 0, 0]} size={node.textSize ?? 0.4} color={node.color} />;
    case 'axes': return <AxesBody size={num(node.size as number | undefined, 3)} />;
    case 'grid': return <gridHelper args={[num(node.size as number | undefined, 8), 16, '#6fb7d6', '#2c5a70']} />;
    default: return null;
  }
}

function PolyTube({ node, material }: { node: SceneNode; material: THREE.MeshStandardMaterial }) {
  const { scope } = useContext(RenderCtx)!;
  const mesh = useRef<THREE.Mesh>(null);
  const dynamic = useMemo(() => isDynamic(node, node.curve), [node]);
  const last = useRef(-1);
  const build = () => {
    scope.t = 0;
    let pts = node.kind === 'curve' || node.curve ? curvePoints(node.curve!, scope) : (node.points ?? []).map((q) => new THREE.Vector3(...q));
    const dp = Math.min(Math.max(evalScalar(node.drawProgress, scope, 1), 0), 1);
    if (dp < 1) pts = pts.slice(0, Math.max(2, Math.floor(pts.length * dp)));
    return tubeFromPoints(pts, evalScalar(node.tube, scope, 0.03));
  };
  const geo = useMemo(build, [node, JSON.stringify(Object.entries(scope).filter(([k]) => k !== 'time' && k !== 'i' && k !== 'n' && k !== 't').map(([, v]) => v))]); // eslint-disable-line react-hooks/exhaustive-deps
  useDisposable(geo);
  useFrame(({ clock }) => {
    if (!dynamic && node.drawProgress === undefined) return;
    const now = clock.elapsedTime; if (now - last.current < 1 / 30) return; last.current = now;
    const m = mesh.current; if (!m) return;
    const g = build(); m.geometry.dispose(); m.geometry = g;
  });
  return <mesh ref={mesh} geometry={geo} material={material} />;
}

function SurfaceMesh({ node, material }: { node: SceneNode; material: THREE.MeshStandardMaterial }) {
  const { scope } = useContext(RenderCtx)!;
  const mesh = useRef<THREE.Mesh>(null);
  const dynamic = useMemo(() => isDynamic(node, node.surface), [node]);
  const lo = useMemo(() => toColor(node.color), [node.color]);
  const hi = useMemo(() => (node.colorTo ? toColor(node.colorTo) : undefined), [node.colorTo]);
  const build = () => surfaceGeometry(node.surface!, scope, hi ? lo : undefined, hi);
  const geo = useMemo(build, [node, JSON.stringify(Object.entries(scope).filter(([k]) => !['time', 'i', 'n', 'u', 'v'].includes(k)).map(([, v]) => v))]); // eslint-disable-line react-hooks/exhaustive-deps
  useDisposable(geo);
  useEffect(() => { material.vertexColors = !!hi; material.needsUpdate = true; }, [hi, material]);
  const last = useRef(-1);
  useFrame(({ clock }) => {
    if (!dynamic) return;
    const now = clock.elapsedTime; if (now - last.current < 1 / 24) return; last.current = now;
    const m = mesh.current; if (!m) return;
    const g = build(); m.geometry.dispose(); m.geometry = g;
  });
  return <mesh ref={mesh} geometry={geo} material={material} />;
}

function ArrowBody({ node, material }: { node: SceneNode; material: THREE.MeshStandardMaterial }) {
  const { scope } = useContext(RenderCtx)!;
  const m = useRef<THREE.Mesh>(null);
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0) }), []);
  const thick = useRef(1);
  useFrame(() => {
    const mesh = m.current; if (!mesh) return;
    vec3(node.from, scope, [0, 0, 0], tmp.a); vec3(node.to, scope, [0, 1, 0], tmp.b);
    const d = tmp.b.sub(tmp.a), len = d.length();
    mesh.position.copy(tmp.a);
    if (len > 1e-6) mesh.quaternion.copy(tmp.q.setFromUnitVectors(tmp.up, d.normalize()));
    thick.current = Math.max(evalScalar(node.tube, scope, 0.04) / 0.035, 0.2);
    mesh.scale.set(thick.current, Math.max(len, 1e-4), thick.current);
  });
  return <mesh ref={m} geometry={unitArrowGeometry()} material={material} />;
}

function LinkBody({ node, material }: { node: SceneNode; material: THREE.MeshStandardMaterial }) {
  const { registry, scope } = useContext(RenderCtx)!;
  const mesh = useRef<THREE.Mesh>(null);
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), pw: new THREE.Vector3(), qw: new THREE.Quaternion() }), []);
  const geo = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), []);
  useDisposable(geo);
  useFrame(() => {
    const m = mesh.current; if (!m) return;
    const A = registry.get(node.a!), B = registry.get(node.b!);
    if (!A || !B) { m.visible = false; return; }
    m.visible = true;
    A.getWorldPosition(tmp.a); B.getWorldPosition(tmp.b);
    // compute in the link's parent (its group) local space
    const parent = m.parent!;
    parent.worldToLocal(tmp.a); parent.worldToLocal(tmp.b);
    const d = tmp.b.clone().sub(tmp.a), len = d.length();
    m.position.copy(tmp.a).addScaledVector(d, 0.5);
    if (len > 1e-6) m.quaternion.copy(tmp.q.setFromUnitVectors(tmp.up, d.normalize()));
    // compensate the parent's world scale so thickness stays in world-ish units
    parent.getWorldScale(tmp.pw);
    const k = Math.max(tmp.pw.x, 1e-4);
    const r = Math.max(evalScalar(node.tube, scope, 0.05), 0.003);
    m.scale.set(r / k, len, r / k);
  });
  return <mesh ref={mesh} geometry={geo} material={material} />;
}

function FieldBody({ node }: { node: SceneNode }) {
  const { scope } = useContext(RenderCtx)!;
  const f = node.field!;
  const total = f.counts[0] * f.counts[1] * f.counts[2];
  const inst = useRef<THREE.InstancedMesh>(null);
  const dyn = useMemo(() => isDynamic(node, f), [node, f]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const col = useMemo(() => new THREE.Color(), []);
  const cA = useMemo(() => toColor(node.color, '#4aa8ff'), [node.color]);
  const cB = useMemo(() => toColor(node.colorTo, '#ff6b4a'), [node.colorTo]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1, emissiveIntensity: 0.35 }), []);
  useDisposable(mat);
  const done = useRef('');
  useFrame(() => {
    const m = inst.current; if (!m) return;
    const sig = JSON.stringify(Object.entries(scope).filter(([k]) => !['time', 'i', 'n', 'x', 'y', 'z'].includes(k)).map(([, v]) => v));
    if (!dyn && done.current === sig) return; done.current = sig;
    const [nx, ny, nz] = f.counts, [lo, hi] = f.bounds, sc = f.arrowScale ?? 0.6;
    let mags: number[] = [], k = 0, maxMag = 1e-9;
    const vecs: THREE.Vector3[] = [];
    for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) for (let c = 0; c < nz; c++) {
      scope.x = nx === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * a) / (nx - 1); scope.y = ny === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * b) / (ny - 1); scope.z = nz === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * c) / (nz - 1);
      const v = new THREE.Vector3(evalScalar(f.x, scope), evalScalar(f.y, scope), evalScalar(f.z, scope));
      mags.push(v.length()); maxMag = Math.max(maxMag, v.length()); vecs.push(v);
      dummy.position.set(scope.x!, scope.y!, scope.z!); dummy.userData.v = v; k++;
      void dummy;
    }
    k = 0;
    for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) for (let c = 0; c < nz; c++) {
      const v = vecs[k]!, mg = mags[k]!;
      dummy.position.set(nx === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * a) / (nx - 1), ny === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * b) / (ny - 1), nz === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * c) / (nz - 1));
      if (mg > 1e-9) dummy.quaternion.setFromUnitVectors(up, dir.copy(v).normalize()); else dummy.quaternion.identity();
      const len = (f.normalize ? 1 : mg / maxMag) * sc * ((hi - lo) / Math.max(Math.max(nx, ny, nz) - 1, 1)) * 1.1;
      dummy.scale.setScalar(Math.max(len, 0.001)); dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix); m.setColorAt(k, col.copy(cA).lerp(cB, mg / maxMag)); k++;
    }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={inst} args={[unitArrowGeometry(), mat, total]} frustumCulled={false} />;
}

function ParticleBody({ node }: { node: SceneNode }) {
  const { scope } = useContext(RenderCtx)!;
  const p = { ...node.particles!, count: Math.min(node.particles!.count, LIMITS.maxParticles) };
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
    const rnd = new Float32Array(p.count * 3); for (let k = 0; k < rnd.length; k++) rnd[k] = Math.random();
    g.userData.rnd = rnd; return g;
  }, [p.count]);
  useDisposable(geo);
  const mat = useMemo(() => new THREE.PointsMaterial({ size: p.size ?? 0.08, map: softSprite(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: toColor(node.color, '#9fe0ff'), sizeAttenuation: true }), [p.size, node.color]);
  useDisposable(mat);
  useFrame(() => {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute, rnd = geo.userData.rnd as Float32Array;
    scope.n = p.count;
    for (let k = 0; k < p.count; k++) {
      scope.i = k; scope.r1 = rnd[k * 3]!; scope.r2 = rnd[k * 3 + 1]!; scope.r3 = rnd[k * 3 + 2]!;
      pos.setXYZ(k, evalScalar(p.x, scope), evalScalar(p.y, scope), evalScalar(p.z, scope));
    }
    pos.needsUpdate = true;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

function AxesBody({ size }: { size: number }) {
  const arrows: [string, [number, number, number], [number, number, number]][] = [['#ff6b6b', [size, 0, 0], [0, 0, -90]], ['#6bff9a', [0, size, 0], [0, 0, 0]], ['#6bb8ff', [0, 0, size], [90, 0, 0]]];
  return (
    <>
      {arrows.map(([c, , rot], i) => (
        <mesh key={i} rotation={rot.map((d) => d * D2R) as [number, number, number]} position={[0, 0, 0]} scale={[1, size, 1]} geometry={unitArrowGeometry()}>
          <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.4} transparent opacity={0.85} />
        </mesh>
      ))}
    </>
  );
}
