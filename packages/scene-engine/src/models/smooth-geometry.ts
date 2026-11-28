import * as THREE from 'three';
const cache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** Smooth organic atlas meshes across UV seams without merging vertices or
 * changing skin indices, skin weights, UVs, groups or material boundaries. */
export function smoothGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const cached = cache.get(source);
  if (cached) return cached;
  const geometry = source.clone();
  geometry.computeVertexNormals();
  const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
  const sums = new Map<string, THREE.Vector3>();
  const keys: string[] = [];
  for (let i = 0; i < positions.count; i++) {
    const key = `${Math.round(positions.getX(i) * 10000)},${Math.round(positions.getY(i) * 10000)},${Math.round(positions.getZ(i) * 10000)}`;
    keys.push(key);
    const n = sums.get(key) ?? new THREE.Vector3();
    n.x += normals.getX(i); n.y += normals.getY(i); n.z += normals.getZ(i); sums.set(key, n);
  }
  for (const value of sums.values()) value.normalize();
  for (let i = 0; i < positions.count; i++) { const n = sums.get(keys[i]!)!; normals.setXYZ(i, n.x, n.y, n.z); }
  cache.set(source, geometry);
  return geometry;
}
