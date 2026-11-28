import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { smoothGeometry } from './smooth-geometry';
import type { ModelBounds } from './normalization';

const boundsCache = new WeakMap<THREE.Object3D, ModelBounds>();
const materials = new WeakMap<THREE.Material, Map<string, THREE.Material>>();

/** Preserve Kenney's atlas; give the guide a sea-glass / porcelain palette.
 * Variants are shared across clones. Never mutate GLTFLoader's cached materials.
 */
function cohesiveMaterial(source: THREE.Material, guide: boolean, tint?: string, glow?: string): THREE.Material {
  let variants = materials.get(source);
  if (!variants) { variants = new Map(); materials.set(source, variants); }
  const key = `${guide}:${tint ?? ''}:${glow ?? ''}`;
  const cached = variants.get(key);
  if (cached) return cached;
  const result = source.clone();
  if (result instanceof THREE.MeshStandardMaterial) {
    result.flatShading = false;
    result.roughness = 0.72;
    result.envMapIntensity = 0.65;
    result.metalness = 0.04;
    if (guide) result.color.set(source.name === 'Main' ? '#b9e4d7' : source.name === 'Grey' ? '#f2e7d5' : '#233e50');
    // Tint the guide's shell only, retaining the readable dark face. Atlas models
    // receive a gentle tint so UV palette details and eyes remain visible.
    if (tint && (!guide || source.name === 'Main')) result.color.lerp(new THREE.Color(tint), guide ? 0.75 : 0.3);
    if (glow) { result.emissive.set(glow); result.emissiveIntensity = 0.26; }
  }
  variants.set(key, result);
  return result;
}

export function modelBounds(source: THREE.Object3D): ModelBounds {
  const cached = boundsCache.get(source);
  if (cached) return cached;
  source.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(source, true);
  const bounds: ModelBounds = { min: box.min.toArray(), max: box.max.toArray() };
  boundsCache.set(source, bounds);
  return bounds;
}

/** Skeletons and morph weights belong to the instance; geometry/materials are shared. */
export function cloneModel(source: THREE.Object3D, guide: boolean, shadows: boolean, tint?: string, glow?: string): THREE.Object3D {
  const instance = clone(source);
  instance.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (node instanceof THREE.SkinnedMesh || /tree|rock|hill|mountain|cloud/i.test(node.name)) node.geometry = smoothGeometry(node.geometry);
    node.castShadow = shadows;
    node.receiveShadow = shadows;
    node.material = Array.isArray(node.material)
      ? node.material.map((material) => cohesiveMaterial(material, guide, tint, glow))
      : cohesiveMaterial(node.material, guide, tint, glow);
    // Animated extremities can leave the rest-pose bounding sphere.
    if (node instanceof THREE.SkinnedMesh) node.frustumCulled = false;
  });
  return instance;
}
