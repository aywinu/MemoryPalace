import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { cloneModel, modelBounds } from './model-resources';
import { normalizeModel, type Triple } from './normalization';
import { easeInOutCubic } from '../animations/easing';

/** Cached atlas and PBR materials; animated mill parts belong only to this clone. */
export function KayModel({ path, height, footprint, low = false }: { path: string; height: number; footprint?: number; low?: boolean }) {
  const { scene } = useGLTF(path, false, false);
  const instance = useMemo(() => cloneModel(scene, false, !low), [scene, low]);
  const fit = useMemo(() => normalizeModel(modelBounds(scene), height, footprint), [scene, height, footprint]);
  const moving = useMemo(() => {
    const nodes: { node: THREE.Object3D; axis: 'z'; initial: number }[] = [];
    instance.traverse((node) => {
      if (/fan|wheel/i.test(node.name)) {
        // Both authored pivots have their wheel/fan in the local XY plane.
        const axis = 'z' as const;
        nodes.push({ node, axis, initial: node.rotation[axis] });
      }
    });
    return nodes;
  }, [instance]);
  useFrame(({ clock }) => {
    for (const { node, axis, initial } of moving) node.rotation[axis] = initial + clock.elapsedTime * 0.45;
    if (path.includes('/flag_')) instance.rotation.z = Math.sin(clock.elapsedTime * 1.7) * 0.035;
  });
  return <group scale={fit.scale} position={fit.offset} dispose={null}><primitive object={instance} /></group>;
}

export interface KayPlacement { id: string; position: Triple; scale?: number; rotation?: number }
/** Repeated tiles/vegetation share primitives and materials. Stable ids preserve
 * animation clocks when a ring grows; only appended instances rise from below. */
export function KayInstances({ path, placements, scale = 1, low = false, animate = false, knownIds, tint }: { path: string; placements: KayPlacement[]; scale?: number; low?: boolean; animate?: boolean; knownIds?: ReadonlySet<string> | undefined; /** Recolour the model (e.g. island biome tiles) while keeping its shape. */ tint?: string | undefined }) {
  const { scene } = useGLTF(path, false, false);
  const parts = useMemo(() => {
    const clone = cloneModel(scene, false, !low);
    clone.updateMatrixWorld(true);
    const result: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; matrix: THREE.Matrix4 }[] = [];
    // Biome tint: the atlas texture would multiply any tint back to grass-green, so tinted
    // tiles drop the map and take the biome colour (sides stay darker via a second shade).
    const biome = (m: THREE.Material, i: number) => {
      if (!tint || !(m instanceof THREE.MeshStandardMaterial)) return m;
      const next = m.clone();
      next.map = null;
      next.color.set(tint);
      if (i > 0) next.color.multiplyScalar(0.82);
      next.needsUpdate = true;
      return next;
    };
    let meshIndex = 0;
    clone.traverse((node) => { if (node instanceof THREE.Mesh) { const i = meshIndex++; result.push({ geometry: node.geometry, material: Array.isArray(node.material) ? node.material.map((m, k) => biome(m, k)) : biome(node.material, i), matrix: node.matrixWorld.clone() }); } });
    return result;
  }, [scene, low, tint]);
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const ages = useRef(new Map<string, number>());
  const scratch = useMemo(() => ({ object: new THREE.Object3D(), matrix: new THREE.Matrix4() }), []);
  const dirty = useRef(true);
  useLayoutEffect(() => {
    for (const p of placements) if (!ages.current.has(p.id)) ages.current.set(p.id, animate && !knownIds?.has(p.id) ? 0 : 1);
    const ids = new Set(placements.map((p) => p.id));
    for (const id of ages.current.keys()) if (!ids.has(id)) ages.current.delete(id);
    dirty.current = true;
  }, [placements, animate, knownIds]);
  useEffect(() => { const owned = meshes.current.slice(); return () => { for (const mesh of owned) mesh?.dispose(); }; }, [parts, placements.length]);
  useFrame((_, dt) => {
    if (!dirty.current) return;
    let animating = false;
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i]!;
      const age = Math.min(1, (ages.current.get(p.id) ?? 0) + dt / 0.85);
      ages.current.set(p.id, age);
      if (age < 1) animating = true;
      const t = easeInOutCubic(age);
      scratch.object.position.set(p.position[0], p.position[1] - (1 - t) * 1.4, p.position[2]);
      scratch.object.rotation.set(0, p.rotation ?? 0, 0);
      scratch.object.scale.setScalar(scale * (p.scale ?? 1) * Math.max(0.001, t));
      scratch.object.updateMatrix();
      for (let j = 0; j < parts.length; j++) meshes.current[j]?.setMatrixAt(i, scratch.matrix.multiplyMatrices(scratch.object.matrix, parts[j]!.matrix));
    }
    for (const mesh of meshes.current) if (mesh) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); }
    dirty.current = animating;
  });
  return <group dispose={null}>{parts.map((part, i) => <instancedMesh key={`${i}:${placements.length}`} ref={(mesh) => { meshes.current[i] = mesh; }} args={[part.geometry, part.material, placements.length]} castShadow={!low} receiveShadow={!low} frustumCulled={false} />)}</group>;
}
