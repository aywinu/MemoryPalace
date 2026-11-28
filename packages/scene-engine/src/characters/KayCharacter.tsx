import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { cloneModel, modelBounds } from '../models/model-resources';
import { normalizeModel } from '../models/normalization';
import type { ModelMotion } from '../models/Model';

/** SkeletonUtils clone per actor; shared geometry/atlas/PBR materials. Only
 * nonviolent authored clips are requested. useAnimations owns mixer cleanup. */
export function KayCharacter({ path, height, motion, low = false }: { path: string; height: number; motion: RefObject<ModelMotion>; low?: boolean }) {
  const { scene, animations } = useGLTF(path, false, false);
  const instance = useMemo(() => cloneModel(scene, false, true), [scene]);
  const fit = useMemo(() => normalizeModel(modelBounds(scene), height), [scene, height]);
  const { actions } = useAnimations(animations, instance);
  const current = useRef<{ name: string; token: number; action: THREE.AnimationAction | null; speed: number; loop: boolean }>({ name: '', token: -1, action: null, speed: 1, loop: true });
  useEffect(() => {
    instance.traverse((node) => { if (node instanceof THREE.Mesh) { node.castShadow = !low; node.receiveShadow = !low; } });
  }, [instance, low]);
  useEffect(() => () => {
    const skeletons = new Set<THREE.Skeleton>();
    instance.traverse((node) => { if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton); });
    for (const skeleton of skeletons) skeleton.dispose();
  }, [instance]);
  useFrame(() => {
    const request = motion.current, previous = current.current;
    if (previous.name === request.clip && previous.token === (request.token ?? 0) && previous.speed === (request.speed ?? 1) && previous.loop === (request.loop ?? true)) return;
    const action = actions[request.clip] ?? actions.Unarmed_Idle;
    if (!action) return;
    action.reset().setEffectiveWeight(1).setEffectiveTimeScale(request.speed ?? 1);
    action.setLoop(request.loop === false ? THREE.LoopOnce : THREE.LoopRepeat, request.loop === false ? 1 : Infinity);
    action.clampWhenFinished = true;
    action.play();
    if (previous.action && previous.action !== action) previous.action.crossFadeTo(action, 0.35, false);
    else action.fadeIn(0.25);
    previous.action = action; previous.name = request.clip; previous.token = request.token ?? 0;
    previous.speed = request.speed ?? 1; previous.loop = request.loop ?? true;
  });
  return <group scale={fit.scale} position={fit.offset} dispose={null}><primitive object={instance} /></group>;
}
