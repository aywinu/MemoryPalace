import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { MODEL_REGISTRY, type ModelDefinition, type ModelId } from '../registry/asset-registry';
import { cloneModel, modelBounds } from './model-resources';
import { normalizeModel } from './normalization';

export interface ModelMotion {
  clip: string;
  loop?: boolean;
  /** A new token replays a gesture even if its clip name is unchanged. */
  token?: number;
  speed?: number;
}

/** Suspense handles loading; this boundary also handles rejected GLBs/textures.
 * Remounting (e.g. re-entering a room) gives an instance a fresh boundary.
 */
export class ModelBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) { console.error('[ModelBoundary] model failed, showing fallback:', error); }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function ModelFallback({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  return <ModelBoundary fallback={fallback}><Suspense fallback={fallback}>{children}</Suspense></ModelBoundary>;
}

export interface ModelProps {
  model: ModelId;
  height: number;
  maxFootprint?: number;
  shadows?: boolean;
  tint?: string | undefined;
  glow?: string | undefined;
  motion?: RefObject<ModelMotion>;
  paused?: boolean;
}

/** One mixer per instance. Playback follows refs so walking never causes frame-rate React renders. */
export function Model({ model, height, maxFootprint, shadows = true, tint, glow, motion, paused = false }: ModelProps) {
  const definition: ModelDefinition = MODEL_REGISTRY[model];
  const { scene, animations } = useGLTF(definition.path, false, false);
  const instance = useMemo(() => cloneModel(scene, model === 'guide', shadows, tint, glow), [scene, model, shadows, tint, glow]);
  const fit = useMemo(() => normalizeModel(modelBounds(scene), height, maxFootprint), [scene, height, maxFootprint]);
  const mixer = useMemo(() => new THREE.AnimationMixer(instance), [instance]);
  const playback = useRef<{ key: string; action: THREE.AnimationAction | null }>({ key: '', action: null });
  const idle = definition.idle;

  useEffect(() => {
    playback.current = { key: '', action: null };
    const finished = () => {
      const idleClip = animations.find((clip) => clip.name === idle);
      if (!idleClip) return;
      const action = mixer.clipAction(idleClip).reset().setLoop(THREE.LoopRepeat, Infinity).play();
      action.clampWhenFinished = false;
      action.setEffectiveTimeScale(1).setEffectiveWeight(1);
      playback.current.action?.fadeOut(0.22);
      action.fadeIn(0.22);
      playback.current.action = action;
    };
    mixer.addEventListener('finished', finished);
    return () => {
      mixer.removeEventListener('finished', finished);
      mixer.stopAllAction();
      mixer.uncacheRoot(instance);
      // SkeletonUtils owns these bone textures, while meshes/materials stay cached.
      const skeletons = new Set<THREE.Skeleton>();
      instance.traverse((node) => { if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton); });
      for (const skeleton of skeletons) skeleton.dispose();
    };
  }, [mixer, instance, animations, idle]);

  useFrame((_, dt) => {
    if (!animations.length) return;
    const request = motion?.current;
    const name = request?.clip ?? idle;
    const key = `${name}:${request?.token ?? 0}:${request?.loop ?? true}:${request?.speed ?? 1}`;
    if (playback.current.key !== key) {
      const clip = animations.find((candidate) => candidate.name === name) ?? animations.find((candidate) => candidate.name === idle);
      if (clip) {
        const action = mixer.clipAction(clip);
        if (playback.current.action !== action) playback.current.action?.fadeOut(0.22);
        action.reset().setLoop(request?.loop === false ? THREE.LoopOnce : THREE.LoopRepeat, request?.loop === false ? 1 : Infinity);
        action.clampWhenFinished = request?.loop === false;
        action.setEffectiveWeight(1).setEffectiveTimeScale(request?.speed ?? 1).fadeIn(0.22).play();
        playback.current.action = action;
      }
      playback.current.key = key;
    }
    if (!paused) mixer.update(Math.min(dt, 0.05));
  });

  return <group position={fit.offset} scale={fit.scale} dispose={null}><primitive object={instance} /></group>;
}
