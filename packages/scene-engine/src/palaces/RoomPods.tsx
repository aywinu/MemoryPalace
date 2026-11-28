import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { TextSprite } from '../labels/TextSprite';
import * as THREE from 'three';
import type { RoomState } from '@memory-palace/shared';
import { GrowIn } from '../animations/GrowIn';
import type { PalaceTheme } from './themes';

/**
 * Palace view: each room is a glowing stepping-stone "door" arranged on an
 * arc in front of the building. Tapping one enters that room.
 */

const pad = new THREE.CylinderGeometry(0.42, 0.48, 0.14, 48);
const orb = new THREE.SphereGeometry(0.18, 24, 16);

const STATUS_COLOR: Record<RoomState['status'], string> = {
  new: '#dfe6e9',
  in_progress: '#ffd166',
  completed: '#06d6a0',
};

import { roomPodPosition } from './room-pod-position';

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
            <meshStandardMaterial color={theme.trim} />
          </mesh>
          <mesh ref={orbRef} geometry={orb} position={[0, 0.5, 0]}>
            <meshStandardMaterial color={STATUS_COLOR[room.status]} emissive={STATUS_COLOR[room.status]} emissiveIntensity={0.6} />
          </mesh>
          <TextSprite text={room.title} position={[0, 1.05, 0]} height={0.2} />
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
