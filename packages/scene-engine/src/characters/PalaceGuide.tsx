import { TextSprite } from '../labels/TextSprite';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';

import { Vector3, type Group } from 'three';
import type { SceneSnapshot } from '@memory-palace/shared';
import { ModelFallback, type ModelMotion } from '../models/Model';
import { turnToward, type Triple } from '../models/normalization';
import { ProceduralAssetMesh } from '../primitives/AssetMesh';
import { KayCharacter } from './KayCharacter';
import { KAY } from '../models/kaykit-catalog';
import { guideLoop, guideReaction, type GuideState } from './guide-behavior';

interface GuideProps {
  scene?: SceneSnapshot;
  state?: GuideState;
  position?: Triple;
  height?: number;
  low?: boolean;
  label?: boolean;
}

function GuideActor({ scene, state = 'idle', height = 1.65, low = false }: GuideProps) {
  const body = useRef<Group>(null);
  const worldPosition = useMemo(() => new Vector3(), []);
  const elapsed = useRef(0);
  const previous = useRef(scene);
  const reaction = useRef<{ clip: string; until: number; token: number } | null>(null);
  const motion = useRef<ModelMotion>({ clip: 'Interact', loop: false });
  useEffect(() => {
    const clip = guideReaction(previous.current, scene);
    if (clip) reaction.current = { clip, until: elapsed.current + 1.8, token: scene!.revision };
    previous.current = scene;
  }, [scene]);
  useFrame(({ camera }, dt) => {
    elapsed.current += Math.min(dt, 0.05);
    const t = elapsed.current;
    const cue = reaction.current;
    if (cue && t < cue.until) { motion.current.clip = cue.clip; motion.current.loop = false; motion.current.token = cue.token; }
    else if (t < 2.1) { motion.current.clip = 'Interact'; motion.current.loop = false; }
    else guideLoop(state, t, motion.current);
    if (!body.current) return;
    // Default to the learner. A scene camera target turns the guide toward the lesson.
    const target = scene?.cameraTarget;
    body.current.getWorldPosition(worldPosition);
    const yaw = target ? Math.atan2(target.x - worldPosition.x, target.z - worldPosition.z) : Math.atan2(camera.position.x - worldPosition.x, camera.position.z - worldPosition.z);
    body.current.rotation.y = turnToward(body.current.rotation.y, yaw, dt);
    body.current.rotation.z = state === 'thinking' ? Math.sin(t * 1.4) * 0.035 : 0;
    body.current.rotation.x = state === 'listening' ? 0.045 : 0;
  });
  return <group ref={body}><KayCharacter path={KAY.mage} height={height} low={low} motion={motion} /></group>;
}

export function PalaceGuide({ position = [3.65, 0.06, 0.35], height = 1.65, low = false, label = true, ...props }: GuideProps) {
  return <group position={position}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]}>
      <ringGeometry args={[height * 0.32, height * 0.38, 40]} />
      <meshBasicMaterial color="#e7c98c" transparent opacity={0.7} depthWrite={false} />
    </mesh>
    <ModelFallback fallback={<group scale={height / 1.24}><ProceduralAssetMesh assetId="character" color="#b9e4d7" /></group>}>
      <GuideActor {...props} position={position} height={height} low={low} />
    </ModelFallback>
    {label && <TextSprite text="PALACE GUIDE" position={[0, height + 0.28, 0]} height={0.16} color="#355b62" background="rgba(255,250,235,0.92)" />}
  </group>;
}
