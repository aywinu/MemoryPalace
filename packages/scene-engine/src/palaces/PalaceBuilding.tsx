import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { BuildingConfig } from '@memory-palace/shared';
import { addedModuleIds, CELEBRATION_SECONDS } from '../animations/growth';
import { GrowthCelebration, type GrowthBurst } from '../animations/GrowthCelebration';
import { GrowIn } from '../animations/GrowIn';
import type { PalaceTheme } from './themes';
import { ModelFallback } from '../models/Model';
import { KayModel } from '../models/KayModel';
import { KAY } from '../models/kaykit-catalog';
import { buildingComposition, type BuildingPiece } from './building-composition';

function BuildingFallback({ piece, theme }: { piece: BuildingPiece; theme: PalaceTheme }) {
  return <group>
    <RoundedBox args={[piece.footprint * 0.8, piece.height * 0.6, piece.footprint * 0.75]} radius={0.09} smoothness={3} position={[0, piece.height * 0.3, 0]}><meshStandardMaterial color={theme.wall} roughness={0.7} /></RoundedBox>
    <mesh position={[0, piece.height * 0.72, 0]}><coneGeometry args={[piece.footprint * 0.66, piece.height * 0.35, 4]} /><meshStandardMaterial color={theme.roof} roughness={0.6} /></mesh>
  </group>;
}
function ConstructingPiece({ piece, theme, low, fresh }: { piece: BuildingPiece; theme: PalaceTheme; low: boolean; fresh: boolean }) {
  const scaffolding = useRef<THREE.Group>(null);
  const finished = useRef<THREE.Group>(null);
  const elapsed = useRef(fresh ? 0 : 2);
  useFrame((_, dt) => {
    elapsed.current += dt;
    if (scaffolding.current) scaffolding.current.visible = elapsed.current < 0.8;
    if (finished.current) {
      finished.current.visible = elapsed.current >= 0.8;
      finished.current.scale.setScalar(Math.max(0.001, Math.min(1, (elapsed.current - 0.8) / 0.5)));
    }
  });
  return <group position={piece.position} rotation={[0, piece.rotation, 0]}>
    {fresh && <group ref={scaffolding}><ModelFallback fallback={<BuildingFallback piece={piece} theme={theme} />}><KayModel path={KAY.stage} height={piece.height * 0.6} footprint={piece.footprint} low={low} /></ModelFallback></group>}
    <group ref={finished} visible={!fresh}>
      <ModelFallback fallback={<BuildingFallback piece={piece} theme={theme} />}><KayModel path={piece.path} height={piece.height} footprint={piece.footprint} low={low} /></ModelFallback>
    </group>
  </group>;
}
export const PalaceBuilding = memo(function PalaceBuilding({ config, theme, active = true, low = false, palaceId, moduleHistory, night = false }: {
  night?: boolean; config: BuildingConfig; theme: PalaceTheme; active?: boolean; low?: boolean; palaceId?: string;
  moduleHistory?: Map<string, ReadonlySet<string>> | undefined;
}) {
  const pieces = useMemo(() => buildingComposition(config), [config]);
  const previous = useRef<ReadonlySet<string> | null>(palaceId ? moduleHistory?.get(palaceId) ?? null : null);
  const fresh = useMemo(() => new Set(addedModuleIds(previous.current, pieces.map((p) => p.id))), [pieces]);
  const modules = useRef(new Map<string, THREE.Group>());
  const burst = useRef<GrowthBurst>({ startedAt: 0, elapsed: CELEBRATION_SECONDS, height: 2.4, modules: [] });
  const pendingBurst = useRef(-1);
  useLayoutEffect(() => {
    if (!active) return;
    previous.current = new Set(pieces.map((p) => p.id));
    if (palaceId && moduleHistory) moduleHistory.set(palaceId, previous.current);
    if (fresh.size) pendingBurst.current = 0;
  }, [pieces, active, palaceId, moduleHistory, fresh]);
  useFrame((_, dt) => {
    if (!active || pendingBurst.current < 0) return;
    pendingBurst.current += dt;
    if (pendingBurst.current < 0.8) return;
    burst.current = { startedAt: performance.now(), elapsed: 0, height: 2.4, modules: [...fresh].flatMap((id) => { const node = modules.current.get(id); return node ? [node] : []; }) };
    pendingBurst.current = -1;
  });
  return <group>
    <GrowthCelebration burst={burst} active={active} low={low} />
    {pieces.map((piece) => <group key={piece.id} ref={(node) => { if (node) modules.current.set(piece.id, node); else modules.current.delete(piece.id); }}>
      <GrowIn duration={0.65} animate={previous.current === null || fresh.has(piece.id)}><ConstructingPiece piece={piece} theme={theme} low={low} fresh={fresh.has(piece.id)} /></GrowIn>
    </group>)}
    <group visible={night}>
      {[-0.65,0.65].flatMap(x=>[1.1,1.75].map(y=><mesh key={`${x}:${y}`} position={[x,y,0.78]}><planeGeometry args={[0.22,0.32]}/><meshBasicMaterial color="#ffcc77" toneMapped={false}/></mesh>))}
      {!low && <pointLight position={[0,1.3,1.4]} intensity={2} distance={5} color="#ffbd6c" />}
    </group>
    {/* Grounded amber entry lamps replace the unexplained floating roof crystals. */}
    {[-0.48, 0.48].map((x) => <mesh key={x} position={[x, 0.38, 1.02]}>
      <sphereGeometry args={[0.07, 16, 12]} /><meshStandardMaterial color="#fff1c1" emissive="#ffbc61" emissiveIntensity={night ? 3 : 0.5} toneMapped={false} />
    </mesh>)}
  </group>;
});
