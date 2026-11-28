import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { RoomState } from '@memory-palace/shared';
import { GrowIn } from '../animations/GrowIn';
import { ISLAND_TOP_Y } from '../world/Island';
import type { PalaceTheme } from './themes';

/**
 * Palace view: each room is a glowing stepping-stone "door" arranged on an
 * arc in front of the building. Tapping one enters that room.
 */

const pad = new THREE.CylinderGeometry(0.42, 0.48, 0.14, 6);
const orb = new THREE.IcosahedronGeometry(0.18, 1);

const STATUS_COLOR: Record<RoomState['status'], string> = {
  new: '#dfe6e9',
  in_progress: '#ffd166',
  completed: '#06d6a0',
};

export function roomPodPosition(index: number, count: number): [number, number, number] {
  const spread = Math.min(Math.PI * 0.9, 0.42 * Math.max(1, count - 1));
  const angle = Math.PI / 2 + (count === 1 ? 0 : -spread / 2 + (spread * index) / (count - 1));
  const radius = 3.25;
  return [Math.cos(angle) * radius, ISLAND_TOP_Y + 0.1, Math.sin(angle) * radius];
}

function Pod({ room, index, count, theme, onSelect }: { room: RoomState; index: number; count: number; theme: PalaceTheme; onSelect: () => void }) {
  const orbRef = useRef<THREE.Mesh>(null);
  const hovered = useRef(false);
  useFrame(({ clock }) => {
    if (!orbRef.current) return;
    const t = clock.elapsedTime + index;
    orbRef.current.position.y = 0.5 + Math.sin(t * 2) * 0.06;
    orbRef.current.scale.setScalar(hovered.current ? 1.35 : 1);
  });
  return (
    <group position={roomPodPosition(index, count)}>
      <GrowIn delay={0.15 + index * 0.07}>
        <group
          onClick={(event) => {
            event.stopPropagation();
            onSelect();
          }}
          onPointerOver={(event) => {
            event.stopPropagation();
            hovered.current = true;
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            hovered.current = false;
            document.body.style.cursor = '';
          }}
        >
          <mesh geometry={pad} castShadow receiveShadow>
            <meshStandardMaterial color={theme.trim} flatShading />
          </mesh>
          <mesh ref={orbRef} geometry={orb} position={[0, 0.5, 0]}>
            <meshStandardMaterial color={STATUS_COLOR[room.status]} emissive={STATUS_COLOR[room.status]} emissiveIntensity={0.6} flatShading />
          </mesh>
          <Html position={[0, 1.05, 0]} center zIndexRange={[20, 0]} wrapperClass="mp-html">
            <button
              type="button"
              className={`mp-room-tag mp-room-tag--${room.status}`}
              onClick={(event) => {
                event.stopPropagation();
                onSelect();
              }}
            >
              {room.title}
            </button>
          </Html>
        </group>
      </GrowIn>
    </group>
  );
}

export function RoomPods({ rooms, theme, onSelectRoom }: { rooms: RoomState[]; theme: PalaceTheme; onSelectRoom: (roomId: string) => void }) {
  return (
    <group>
      {rooms.map((room, index) => (
        <Pod key={room.id} room={room} index={index} count={rooms.length} theme={theme} onSelect={() => onSelectRoom(room.id)} />
      ))}
    </group>
  );
}
