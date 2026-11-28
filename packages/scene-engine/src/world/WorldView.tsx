import { buildingComposition } from '../palaces/building-composition';
import { WorldDecorations } from './WorldDecorations';
import { islandStyle } from './island-appearance';
import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { damp } from '../animations/easing';
import { AmbientLife } from './AmbientLife';
import { deriveBuildingConfig, type Location, type PalaceState, type WorldState } from '@memory-palace/shared';
import { Island } from './Island';
import { ISLAND_TOP_Y, palacePosition, palaceScale } from './palace-position';
import { PalaceBuilding } from '../palaces/PalaceBuilding';
import { RoomPods } from '../palaces/RoomPods';
import { getTheme, hashString } from '../palaces/themes';
import { GrowIn } from '../animations/GrowIn';
import { SkyDecor } from './SkyDecor';
import { IslandStudents } from '../characters/IslandStudents';
import { studentCount } from '../characters/guide-behavior';

/**
 * World + Palace views share one scene: the camera flies between islands.
 * In palace view the selected island shows its rooms as stepping stones.
 */

const selectionRing = new THREE.RingGeometry(4.1, 4.15, 96);
const selectionMaterial = new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

interface WorldViewProps {
  active?: boolean;
  quality?: 'high' | 'low';
  moduleHistory?: Map<string, ReadonlySet<string>> | undefined;
  tileHistory?: Map<string, ReadonlySet<string>> | undefined;
  world: WorldState;
  location: Location;
  onSelectPalace: (palaceId: string) => void;
  onSelectRoom: (palaceId: string, roomId: string) => void;
}

const PalaceIsland = memo(function PalaceIsland({
  palace,
  focused,
  dimmed,
  active,
  low,
  students,
  moduleHistory,
  tileHistory,
  night,
  onSelectPalace,
  onSelectRoom,
}: {
  palace: PalaceState;
  focused: boolean;
  dimmed: boolean;
  active: boolean;
  low: boolean;
  students: number;
  night: boolean;
  moduleHistory?: Map<string, ReadonlySet<string>> | undefined;
  tileHistory?: Map<string, ReadonlySet<string>> | undefined;
  onSelectPalace: (palaceId: string) => void;
  onSelectRoom: (palaceId: string, roomId: string) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  const hovered = useRef(false);
  const halo = useRef<THREE.Mesh>(null);
  const theme = getTheme(palace.theme);
  const config = useMemo(() => deriveBuildingConfig(palace), [palace]);
  // Building footprints in island space (the building group sits at z −0.4) so biome props avoid them.
  const obstacles = useMemo(() => buildingComposition(config).map((p) => ({ x: p.position[0], z: p.position[2] - 0.4, r: p.footprint * 0.7 })), [config]);
  const seed = useMemo(() => hashString(palace.id), [palace.id]);
  const position = palacePosition(palace);

  useFrame(({ clock }, dt) => {
    if (!active || !ref.current) return;
    // Gentle bob; frozen while focused so room pods are easy to tap.
    const bob = focused ? 0 : Math.sin(clock.elapsedTime * 0.6 + (seed % 10)) * 0.18;
    const k = damp(7, dt);
    ref.current.position.y += (position.y + bob - ref.current.position.y) * k;
    const over = hovered.current && !focused && !dimmed;
    const scale = ref.current.scale.x + ((over ? 1.025 : 1) * palaceScale(palace) - ref.current.scale.x) * k;
    ref.current.scale.setScalar(scale);
    if (halo.current) {
      halo.current.visible = focused || over;
      halo.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 1.8) * 0.008);
    }
  });

  const select = () => onSelectPalace(palace.id);

  return (
    <group ref={ref} position={[position.x, position.y, position.z]}>
      <GrowIn duration={0.9} animate={!moduleHistory?.has(palace.id)}>
        <group
          onClick={(event) => {
            if (!active) return;
            event.stopPropagation();
            select();
          }}
          onPointerOver={(event) => {
            if (!active) return;
            event.stopPropagation();
            hovered.current = true;
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => { hovered.current = false; document.body.style.cursor = ''; }}
        >
          <mesh ref={halo} geometry={selectionRing} material={selectionMaterial} position={[0, ISLAND_TOP_Y + 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={focused} raycast={() => {}} />
          <Island palaceId={palace.id} tileHistory={tileHistory} seed={seed} style={islandStyle(palace)} theme={theme} detail={config.growthLevel} low={low} obstacles={obstacles} />
          <group position={[0, ISLAND_TOP_Y, -0.4]}>
            <PalaceBuilding night={night} config={config} theme={theme} active={active} low={low} palaceId={palace.id} moduleHistory={moduleHistory} />
          </group>
          <WorldDecorations palace={palace} low={low} />
          {active && <IslandStudents count={low ? (focused ? 1 : 0) : students} seed={seed} low={low} />}
        </group>
        {active && focused && <RoomPods rooms={palace.rooms} theme={theme} onSelectRoom={(roomId) => onSelectRoom(palace.id, roomId)} />}
      </GrowIn>
    </group>
  );
});

function PalaceTags({ world, focusedId, onSelectPalace }: { world: WorldState; focusedId: string | null; onSelectPalace: (palaceId: string) => void }) {
  return (
    <>
      {/* Workaround: with React 19 the FIRST drei <Html> root to mount loses its
          content. Mount an empty, invisible one first so every real tag renders. */}
      <Html position={[0, -1000, 0]} wrapperClass="mp-html">
        <span />
      </Html>
      {world.palaces
        .map((palace) => {
          const p = palacePosition(palace);
          const level = deriveBuildingConfig(palace).growthLevel;
          return (
            <Html key={palace.id} position={[p.x + 0.7, p.y + 3.9 * palaceScale(palace), p.z + 1.5]} center zIndexRange={[28, 28]} wrapperClass="mp-html">
              <button style={{ opacity: palace.id === focusedId ? 0 : 1, pointerEvents: palace.id === focusedId ? 'none' : 'auto' }} type="button" className={`mp-palace-tag${focusedId ? ' mp-palace-tag--dim' : ''}`} onClick={() => onSelectPalace(palace.id)}>
                <span className="mp-palace-tag__name">{palace.name}</span>
                <span className="mp-palace-tag__meta">
                  {palace.rooms.length} rooms · lvl {level}
                </span>
              </button>
            </Html>
          );
        })}
    </>
  );
}

export function WorldView({ world, location, onSelectPalace, onSelectRoom, active = true, quality = 'high', moduleHistory, tileHistory }: WorldViewProps) {
  const focusedId = location.view === 'world' ? null : location.palaceId;
  return (
    <group visible={active}>
      <SkyDecor active={active} low={quality === 'low'} night={world.timeOfDay === 'night' || world.timeOfDay === 'dusk'} />
      {quality === 'high' && <AmbientLife active={active} />}
      {/* Palace name tags live OUTSIDE each island's subtree so a model that is still
          loading (Suspense) or failed can never hide them (it hid the Mathematics tag). */}
      {active && <PalaceTags world={world} focusedId={focusedId} onSelectPalace={onSelectPalace} />}
      {world.palaces.map((palace, index) => (
        <PalaceIsland
          key={palace.id}
          palace={palace}
          night={world.timeOfDay === 'night' || world.timeOfDay === 'dusk'}
          active={active}
          moduleHistory={moduleHistory}
          tileHistory={tileHistory}
          low={quality === 'low'}
          students={studentCount(index, palace.id === focusedId, focusedId !== null)}
          focused={palace.id === focusedId}
          dimmed={focusedId !== null && palace.id !== focusedId}
          onSelectPalace={onSelectPalace}
          onSelectRoom={onSelectRoom}
        />
      ))}
    </group>
  );
}
