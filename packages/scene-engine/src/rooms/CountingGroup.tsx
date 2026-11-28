import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SceneObject } from '@memory-palace/shared';
import { ASSET_PARTS, sharedPartMaterial } from '../primitives/asset-parts';
import { getAsset } from '../registry/asset-registry';
import { damp } from '../animations/easing';
import { bounceOffset, elapsedSinceMount, spawnScale } from '../animations/timing';
import { ObjectBoundary } from './ObjectBoundary';
import { SceneObjectView } from './SceneObjectView';

/** Stable batch owns mount times across highlight/animation fallbacks, so apples never re-pop. */
export function CountingGroup({ objects, instanced, gravity, low = false }: { objects: SceneObject[]; instanced: boolean; gravity: boolean; low?: boolean }) {
  const records = useRef(new Map<string, { mountedAt: number; elapsed: number; x: number; y: number; z: number; rotation: number; animation: string; nonce: number; animationStart: number; animationElapsed: number }>());
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const scratch = useMemo(() => ({ object: new THREE.Object3D(), matrix: new THREE.Matrix4(), color: new THREE.Color() }), []);
  const parts = ASSET_PARTS[objects[0]!.assetId];
  // Create records only for newly committed objects, retaining existing lifetimes after CREATE_GROUP.
  useLayoutEffect(() => {
    const ids = new Set(objects.map((object) => object.id));
    for (const id of records.current.keys()) if (!ids.has(id)) records.current.delete(id);
    for (const object of objects) {
      if (!records.current.has(object.id)) {
        const now = performance.now();
        records.current.set(object.id, { mountedAt: now, elapsed: 0, ...object.position, rotation: object.rotationY, animation: object.animation, nonce: object.animationNonce, animationStart: now, animationElapsed: 0 });
      }
    }
    if (!instanced) return;
    for (let p = 0; p < parts.length; p++) {
      const mesh = meshes.current[p];
      if (!mesh) continue;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < objects.length; i++) mesh.setColorAt(i, scratch.color.set(parts[p]!.color ? '#ffffff' : objects[i]!.color ?? getAsset(objects[i]!.assetId).defaultColor));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [objects, instanced, parts, scratch]);

  useFrame((_, dt) => {
    const now = performance.now();
    const k = damp(4, dt);
    for (let i = 0; i < objects.length; i++) {
      const object = objects[i]!;
      const record = records.current.get(object.id);
      if (!record) continue;
      if (record.animation !== object.animation || record.nonce !== object.animationNonce) {
        record.animation = object.animation;
        record.nonce = object.animationNonce;
        record.animationStart = now;
        record.animationElapsed = 0;
      }
      record.animationElapsed = elapsedSinceMount(record.animationElapsed, dt, record.animationStart, now);
      record.elapsed = elapsedSinceMount(record.elapsed, dt, record.mountedAt, now);
      record.x += (object.position.x - record.x) * k;
      record.y += (object.position.y - record.y) * k;
      record.z += (object.position.z - record.z) * k;
      record.rotation += (object.rotationY - record.rotation) * k;
      if (!instanced) continue;
      const bounce = object.animation === 'bounce' ? bounceOffset(record.animationElapsed, object.orderInGroup, object.animationLoop) : 0;
      scratch.object.position.set(record.x, record.y + bounce, record.z);
      scratch.object.rotation.set(0, record.rotation, 0);
      scratch.object.scale.setScalar(object.scale * spawnScale(record.elapsed, object.orderInGroup));
      scratch.object.updateMatrix();
      for (let p = 0; p < parts.length; p++) {
        scratch.matrix.multiplyMatrices(scratch.object.matrix, parts[p]!.matrix);
        meshes.current[p]?.setMatrixAt(i, scratch.matrix);
      }
    }
    if (instanced) for (const mesh of meshes.current) if (mesh) mesh.instanceMatrix.needsUpdate = true;
  });

  if (!instanced) return <>{objects.map((object) => <ObjectBoundary key={object.id} name={object.id}><SceneObjectView object={object} gravity={gravity} low={low} initialSpawn={records.current.get(object.id)} /></ObjectBoundary>)}</>;
  return <group>{parts.map((part, index) => <instancedMesh key={index} ref={(mesh) => { meshes.current[index] = mesh; }} args={[part.geometry, sharedPartMaterial(part), objects.length]} castShadow={part.shadow ?? false} receiveShadow={objects[0]!.assetId === 'platform'} frustumCulled={false} />)}</group>;
}
