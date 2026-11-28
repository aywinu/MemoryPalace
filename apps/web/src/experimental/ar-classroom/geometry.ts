import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { evalScalar, LIMITS, type Scope, type SceneNode } from '@memory-palace/ar-engine';

type Curve = NonNullable<SceneNode['curve']>;
type Surface = NonNullable<SceneNode['surface']>;

export function curvePoints(spec: Curve, scope: Scope): THREE.Vector3[] {
  const n = Math.min(spec.samples ?? 120, LIMITS.maxSamples);
  const pts: THREE.Vector3[] = [];
  const [a, b] = spec.t;
  for (let k = 0; k < n; k++) {
    scope.t = a + ((b - a) * k) / (n - 1);
    pts.push(new THREE.Vector3(evalScalar(spec.x, scope), evalScalar(spec.y, scope), evalScalar(spec.z, scope)));
  }
  return pts;
}

/** Thin tube along a polyline (WebGL lines are 1px; tubes read as real geometry). */
export function tubeFromPoints(points: THREE.Vector3[], radius: number, closed = false): THREE.BufferGeometry {
  if (points.length < 2) return new THREE.BufferGeometry();
  // dedupe consecutive identical points (degenerate tubes)
  const clean = points.filter((p, i) => i === 0 || p.distanceToSquared(points[i - 1]!) > 1e-10);
  if (clean.length < 2) return new THREE.BufferGeometry();
  const curve = new THREE.CatmullRomCurve3(clean, closed, 'centripetal');
  return new THREE.TubeGeometry(curve, Math.min(clean.length * 2, 800), Math.max(radius, 0.002), 6, closed);
}

export function surfaceGeometry(spec: Surface, scope: Scope, lowColor?: THREE.Color, highColor?: THREE.Color): THREE.BufferGeometry {
  const res = Math.min(spec.res ?? 40, LIMITS.maxSurfaceRes);
  const verts = (res + 1) * (res + 1);
  const pos = new Float32Array(verts * 3);
  const [u0, u1] = spec.u, [v0, v1] = spec.v;
  let k = 0, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i <= res; i++) for (let j = 0; j <= res; j++) {
    scope.u = u0 + ((u1 - u0) * i) / res; scope.v = v0 + ((v1 - v0) * j) / res;
    const y = evalScalar(spec.y, scope);
    pos[k++] = evalScalar(spec.x, scope); pos[k++] = y; pos[k++] = evalScalar(spec.z, scope);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const idx: number[] = [];
  for (let i = 0; i < res; i++) for (let j = 0; j < res; j++) {
    const a = i * (res + 1) + j, b = a + 1, c = a + res + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (lowColor && highColor) {
    const col = new Float32Array(verts * 3);
    const span = maxY - minY || 1;
    const c = new THREE.Color();
    for (let q = 0; q < verts; q++) { c.copy(lowColor).lerp(highColor, (pos[q * 3 + 1]! - minY) / span); col.set([c.r, c.g, c.b], q * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  g.computeVertexNormals();
  return g;
}

/** Unit arrow along +Y from y=0 (tail) to y=1 (tip). */
let arrowGeo: THREE.BufferGeometry | null = null;
export function unitArrowGeometry(): THREE.BufferGeometry {
  if (arrowGeo) return arrowGeo;
  const shaft = new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8); shaft.translate(0, 0.36, 0);
  const head = new THREE.ConeGeometry(0.11, 0.28, 12); head.translate(0, 0.86, 0);
  arrowGeo = mergeGeometries([shaft, head])!;
  return arrowGeo;
}

let spriteTex: THREE.Texture | null = null;
export function softSprite(): THREE.Texture {
  if (spriteTex) return spriteTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.4, 'rgba(255,255,255,0.7)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  spriteTex = new THREE.CanvasTexture(c);
  return spriteTex;
}

export function toColor(c: string | undefined, fallback = '#7fd4ff'): THREE.Color {
  const s = c ?? fallback;
  try { return new THREE.Color(/^[0-9a-fA-F]{3,8}$/.test(s) ? `#${s}` : s); } catch { return new THREE.Color(fallback); }
}
