import { memo, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { Group } from 'three';
import { deriveBuildingConfig, type Location, type PalaceState, type WorldState } from '@memory-palace/shared';
import { Island, ISLAND_TOP_Y } from './Island';
import { PalaceBuilding } from '../palaces/PalaceBuilding';
import { RoomPods } from '../palaces/RoomPods';
import { getTheme, hashString } from '../palaces/themes';
import { islandPosition } from '../primitives/layouts';
import { GrowIn } from '../animations/GrowIn';
import { SkyDecor } from './SkyDecor';

/**
 * World + Palace views share one scene: the camera flies between islands.
 * In palace view the selected island shows its rooms as stepping stones.
 */

interface WorldViewProps {
  world: WorldState;
  location: Location;
  onSelectPalace: (palaceId: string) => void;
  onSelectRoom: (palaceId: string, roomId: string) => void;
}

const PalaceIsland = memo(function PalaceIsland({
  palace,
  focused,
  dimmed,
  onSelectPalace,
  onSelectRoom,
}: {
  palace: PalaceState;
  focused: boolean;
  dimmed: boolean;
  onSelectPalace: (palaceId: string) => void;
  onSelectRoom: (palaceId: string, roomId: string) => void;
}) {
  const ref = useRef<Group>(null);
  const theme = getTheme(palace.theme);
  const config = useMemo(() => deriveBuildingConfig(palace), [palace]);
  const seed = useMemo(() => hashString(palace.id), [palace.id]);
  const position = islandPosition(palace.islandIndex);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    // Gentle bob; frozen while focused so room pods are easy to tap.
    const bob = focused ? 0 : Math.sin(clock.elapsedTime * 0.6 + (seed % 10)) * 0.18;
    ref.current.position.y += (position.y + bob - ref.current.position.y) * 0.1;
  });

  const select = () => onSelectPalace(palace.id);

  return (
    <group ref={ref} position={[position.x, position.y, position.z]}>
      <GrowIn duration={0.9}>
        <group
          onClick={(event) => {
            event.stopPropagation();
            select();
          }}
          onPointerOver={(event) => {
            event.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <Island seed={seed} theme={theme} detail={config.growthLevel} />
          <group position={[0, ISLAND_TOP_Y, -0.4]}>
            <PalaceBuilding config={config} theme={theme} />
          </group>
        </group>
        {!focused && (
          <Html position={[0, config.floors * 1.05 + 2.6, 0]} center zIndexRange={[10, 0]} wrapperClass="mp-html">
            <button type="button" className={`mp-palace-tag${dimmed ? ' mp-palace-tag--dim' : ''}`} onClick={select}>
              <span className="mp-palace-tag__name">{palace.name}</span>
              <span className="mp-palace-tag__meta">
                {palace.rooms.length} rooms · lvl {config.growthLevel}
              </span>
            </button>
          </Html>
        )}
        {focused && <RoomPods rooms={palace.rooms} theme={theme} onSelectRoom={(roomId) => onSelectRoom(palace.id, roomId)} />}
      </GrowIn>
    </group>
  );
});

export function WorldView({ world, location, onSelectPalace, onSelectRoom }: WorldViewProps) {
  const focusedId = location.view === 'world' ? null : location.palaceId;
  return (
    <group>
      <SkyDecor />
      {world.palaces.map((palace) => (
        <PalaceIsland
          key={palace.id}
          palace={palace}
          focused={palace.id === focusedId}
          dimmed={focusedId !== null && palace.id !== focusedId}
          onSelectPalace={onSelectPalace}
          onSelectRoom={onSelectRoom}
        />
      ))}
    </group>
  );
}
