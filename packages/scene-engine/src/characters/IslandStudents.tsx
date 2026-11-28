import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { ModelFallback, type ModelMotion } from '../models/Model';
import { ProceduralAssetMesh } from '../primitives/AssetMesh';
import { turnToward } from '../models/normalization';
import { KAY } from '../models/kaykit-catalog';
import { KayCharacter } from './KayCharacter';
import { characterPath, sampleCharacterPath } from './character-path';

function Student({ index, seed, low }: { index: number; seed: number; low: boolean }) {
  const group = useRef<Group>(null);
  const motion = useRef<ModelMotion>({ clip: 'Walking_A', speed: 0.75 });
  const path = useMemo(() => characterPath(seed, index), [seed, index]);
  const sample = useRef({ x: 0, z: 2.1, yaw: 0, clip: 'Walking_A' });
  const elapsed = useRef(0);
  useFrame((_, dt) => {
    elapsed.current += Math.min(dt, 0.1);
    if (!group.current) return;
    sampleCharacterPath(path, elapsed.current, sample.current);
    group.current.position.set(sample.current.x, 0.32, sample.current.z);
    group.current.rotation.y = turnToward(group.current.rotation.y, sample.current.yaw, dt);
    motion.current.clip = sample.current.clip;
    motion.current.speed = sample.current.clip === 'Walking_A' ? 0.75 : 0.85;
  });
  return <group ref={group} position={[0, 0.32, 2.1]}>
    <ModelFallback fallback={<group scale={0.5}><ProceduralAssetMesh assetId="character" color="#c6d5b0" /></group>}>
      <KayCharacter path={index % 2 ? KAY.mage : KAY.rogue} height={0.72} motion={motion} low={low} />
    </ModelFallback>
  </group>;
}
export function IslandStudents({ count, seed, low = false }: { count: number; seed: number; low?: boolean }) {
  return <>{Array.from({ length: Math.min(low ? 1 : 2, count) }, (_, index) => <Student key={index} index={index} seed={seed} low={low} />)}</>;
}
