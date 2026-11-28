import * as THREE from 'three';
import type { AssetId } from '@memory-palace/shared';

const G = {
  appleBody: (() => {
    const geometry = new THREE.SphereGeometry(0.17, 32, 24);
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const lobes = 1 + 0.045 * Math.cos(Math.atan2(z, x) * 5);
      // Broader shoulders and a shallow stem dimple, retaining the counting footprint.
      const shoulder = 1 + y * 0.25;
      positions.setXYZ(i, x * lobes * shoulder, y > 0.12 ? y - 0.022 * ((y - 0.12) / 0.05) : y, z * lobes * shoulder);
    }
    geometry.computeVertexNormals();
    return geometry;
  })(),
  stem: new THREE.CylinderGeometry(0.015, 0.02, 0.09, 5),
  leaf: new THREE.SphereGeometry(0.06, 6, 4),
  ball: new THREE.SphereGeometry(0.2, 32, 24),
  ballStripe: new THREE.TorusGeometry(0.195, 0.009, 4, 20),
  cube: new THREE.BoxGeometry(0.4, 0.4, 0.4),
  sphere: new THREE.SphereGeometry(0.2, 32, 24),
  basketBody: new THREE.CylinderGeometry(0.46, 0.34, 0.34, 48, 1, true),
  basketBottom: new THREE.CircleGeometry(0.34, 48),
  basketRim: new THREE.TorusGeometry(0.46, 0.035, 12, 48),
  basketWeave: new THREE.TorusGeometry(0.4, 0.012, 8, 48),
  capsule: new THREE.CapsuleGeometry(0.22, 0.38, 4, 8),
  head: new THREE.SphereGeometry(0.2, 10, 8),
  eye: new THREE.SphereGeometry(0.03, 6, 4),
  robotBody: new THREE.BoxGeometry(0.5, 0.5, 0.36),
  robotHead: new THREE.BoxGeometry(0.4, 0.3, 0.32),
  antenna: new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4),
  antennaTip: new THREE.SphereGeometry(0.04, 6, 4),
  leg: new THREE.BoxGeometry(0.12, 0.22, 0.14),
  trunk: new THREE.CylinderGeometry(0.07, 0.1, 0.5, 6),
  cone: new THREE.ConeGeometry(0.5, 0.7, 32),
  shaft: new THREE.CylinderGeometry(0.04, 0.04, 0.8, 6),
  arrowHead: new THREE.ConeGeometry(0.11, 0.24, 6),
  star: (() => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? 0.25 : 0.11;
      const angle = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
    geometry.center();
    return geometry;
  })(),
  parcel: new THREE.BoxGeometry(0.4, 0.34, 0.4),
  tape: new THREE.BoxGeometry(0.41, 0.35, 0.08),
  planet: new THREE.IcosahedronGeometry(0.45, 2),
  planetRing: new THREE.RingGeometry(0.58, 0.78, 32),
  platform: new THREE.CylinderGeometry(0.6, 0.66, 0.15, 48),
  axisX: new THREE.BoxGeometry(3, 0.04, 0.04),
  axisY: new THREE.BoxGeometry(0.04, 2, 0.04),
  axisTip: new THREE.ConeGeometry(0.06, 0.16, 6),
  gridLine: new THREE.BoxGeometry(0.01, 2, 0.01),
};

export interface AssetPart {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  color?: string;
  emissive?: string;
  flat?: boolean;
  side?: THREE.Side;
  opacity?: number;
  shadow?: boolean;
  highlight?: boolean;
}

type Triple = [number, number, number];
function part(geometry: THREE.BufferGeometry, position: Triple, scale: Triple = [1, 1, 1], rotation: Triple = [0, 0, 0], options: Omit<AssetPart, 'geometry' | 'matrix'> = {}): AssetPart {
  return { geometry, matrix: new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale)), ...options };
}
const unit: Triple = [1, 1, 1];
const zero: Triple = [0, 0, 0];
const shadow = { shadow: true };

/** Same immutable part transforms for individual meshes and instanced counting groups. */
export const ASSET_PARTS: Record<AssetId, readonly AssetPart[]> = {
  apple: [part(G.appleBody, [0, 0.17, 0], unit, zero, shadow), part(G.stem, [0, 0.37, 0], unit, zero, { color: '#6b4f2a' }), part(G.leaf, [0.05, 0.38, 0], [1, 0.35, 0.6], [0, 0, -0.5], { color: '#3fbf6a' })],
  ball: [part(G.ball, [0, 0.2, 0], unit, zero, shadow), ...[zero, [Math.PI / 2, 0, 0] as Triple].map((rotation) => part(G.ballStripe, [0, 0.2, 0], unit, rotation, { color: '#fff0cf' }))],
  cube: [part(G.cube, [0, 0.2, 0], unit, zero, shadow)],
  sphere: [part(G.sphere, [0, 0.2, 0], unit, zero, shadow)],
  basket: [part(G.basketBody, [0, 0.17, 0], unit, zero, { ...shadow, side: THREE.DoubleSide }), part(G.basketBottom, [0, 0.005, 0], unit, [-Math.PI / 2, 0, 0], { color: '#a86f3c' }), part(G.basketRim, [0, 0.34, 0], unit, [Math.PI / 2, 0, 0], { color: '#8a5a2b', highlight: true }), ...[0.08, 0.17, 0.26].map((y) => part(G.basketWeave, [0, y, 0], [0.86 + y * 0.88, 0.86 + y * 0.88, 1], [Math.PI / 2, 0, 0], { color: '#edc18d' }))],
  character: [part(G.capsule, [0, 0.45, 0], unit, zero, { ...shadow, flat: false }), part(G.head, [0, 0.92, 0], unit, zero, { ...shadow, color: '#ffd8b1', flat: false }), ...[-0.07, 0.07].map((x) => part(G.eye, [x, 0.95, 0.18], unit, zero, { color: '#2d3436' }))],
  robot: [
    ...[-0.12, 0.12].map((x) => part(G.leg, [x, 0.11, 0], unit, zero, { color: '#8395a7' })),
    part(G.robotBody, [0, 0.47, 0], unit, zero, shadow), part(G.robotHead, [0, 0.88, 0], unit, zero, shadow),
    ...[-0.08, 0.08].map((x) => part(G.eye, [x, 0.9, 0.165], [1.4, 1.4, 1.4], zero, { color: '#00e5ff', emissive: '#00e5ff' })),
    part(G.antenna, [0, 1.1, 0], unit, zero, { color: '#576574' }), part(G.antennaTip, [0, 1.2, 0], unit, zero, { color: '#ff6b6b', emissive: '#ff6b6b' }),
  ],
  tree: [part(G.trunk, [0, 0.25, 0], unit, zero, { ...shadow, color: '#8d5a3b' }), part(G.cone, [0, 0.75, 0], unit, zero, shadow), part(G.cone, [0, 1.1, 0], [0.75, 0.75, 0.75], zero, shadow)],
  arrow: [part(G.shaft, [0, 0.1, 0], unit, [0, 0, -Math.PI / 2]), part(G.arrowHead, [0.5, 0.1, 0], unit, [0, 0, -Math.PI / 2])],
  star: [part(G.star, [0, 0.27, 0], unit, zero, { ...shadow, emissive: '#ffb703' })],
  box: [part(G.parcel, [0, 0.17, 0], unit, zero, shadow), part(G.tape, [0, 0.17, 0], unit, zero, { color: '#f1dca7' }), part(G.tape, [0, 0.17, 0], unit, [0, Math.PI / 2, 0], { color: '#f1dca7' })],
  planet: [part(G.planet, [0, 0.55, 0], unit, zero, shadow), part(G.planetRing, [0, 0.55, 0], unit, [Math.PI / 2.4, 0, -0.2], { color: '#ffd6a5', side: THREE.DoubleSide })],
  platform: [part(G.platform, [0, 0.075, 0])],
  'graph-axes': [part(G.axisX, [1.5, 0.02, 0]), part(G.axisY, [0, 1, 0]), part(G.axisTip, [3.05, 0.02, 0], unit, [0, 0, -Math.PI / 2]), part(G.axisTip, [0, 2.05, 0]), ...[0.5, 1, 1.5, 2, 2.5].map((x) => part(G.gridLine, [x, 1, 0], unit, zero, { color: '#b2bec3', opacity: 0.5 }))],
};

// Materials are shared across assets and groups, including repeated palette/highlight overrides.
const materials = new Map<string, THREE.MeshStandardMaterial>();
export function sharedPartMaterial(part: AssetPart, base = '#ffffff', glow?: string): THREE.MeshStandardMaterial {
  const color = part.color ?? base;
  const emissive = glow ?? part.emissive;
  const key = JSON.stringify([color, emissive, part.flat, part.side, part.opacity]);
  let material = materials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, emissive: emissive ?? '#000000', emissiveIntensity: emissive ? 0.45 : 0, flatShading: false, roughness: 0.75, metalness: 0.02, side: part.side ?? THREE.FrontSide, transparent: part.opacity !== undefined, opacity: part.opacity ?? 1 });
    materials.set(key, material);
  }
  return material;
}
