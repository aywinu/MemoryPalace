import { memo, useMemo } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { SceneLabel, SceneObject, SceneSnapshot } from '@memory-palace/shared';
import { SceneObjectView } from './SceneObjectView';
import { getAsset } from '../registry/asset-registry';
import type { PalaceTheme } from '../palaces/themes';

/**
 * A learning room is its own small scene (not the inside of the exterior
 * mesh): a cozy "dollhouse" corner — floor, two walls, window, rug, props —
 * plus whatever the scene snapshot contains.
 */

const box = new THREE.BoxGeometry(1, 1, 1);
const rug = new THREE.CylinderGeometry(3.1, 3.1, 0.03, 24);
const pot = new THREE.CylinderGeometry(0.22, 0.16, 0.32, 8);
const leaf = new THREE.IcosahedronGeometry(0.35, 0);

function Flat({ color, emissive }: { color: string; emissive?: string }) {
  return <meshStandardMaterial color={color} flatShading roughness={0.9} emissive={emissive ?? '#000000'} emissiveIntensity={emissive ? 0.5 : 0} />;
}

const RoomShell = memo(function RoomShell({ theme }: { theme: PalaceTheme }) {
  return (
    <group>
      {/* floor */}
      <mesh geometry={box} position={[0, -0.1, 0]} scale={[11, 0.2, 10]} receiveShadow>
        <Flat color={theme.floor} />
      </mesh>
      {/* floor planks */}
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} geometry={box} position={[-5 + i * 1.1 + 0.55, 0.002, 0]} scale={[0.02, 0.005, 10]}>
          <Flat color="#c9a878" />
        </mesh>
      ))}
      <mesh geometry={rug} position={[0, 0.02, 0.2]} receiveShadow>
        <Flat color={theme.accent} />
      </mesh>
      {/* back wall + window */}
      <mesh geometry={box} position={[0, 2.5, -5]} scale={[11, 5, 0.2]} receiveShadow>
        <Flat color={theme.roomWall} />
      </mesh>
      <mesh geometry={box} position={[1.8, 2.8, -4.88]} scale={[2.4, 1.7, 0.06]}>
        <Flat color={theme.trim} />
      </mesh>
      <mesh geometry={box} position={[1.8, 2.8, -4.84]} scale={[2.2, 1.5, 0.04]}>
        <Flat color="#bde0fe" emissive="#a2d2ff" />
      </mesh>
      {/* left wall */}
      <mesh geometry={box} position={[-5.5, 2.5, 0]} scale={[0.2, 5, 10]} receiveShadow>
        <Flat color={theme.roomWall} />
      </mesh>
      {/* skirting */}
      <mesh geometry={box} position={[0, 0.12, -4.88]} scale={[11, 0.24, 0.05]}>
        <Flat color={theme.trim} />
      </mesh>
      {/* bookshelf */}
      <group position={[-4.6, 0, -3.2]}>
        <mesh geometry={box} position={[0, 1.1, 0]} scale={[1.2, 2.2, 0.5]} castShadow>
          <Flat color="#a47148" />
        </mesh>
        {[0.55, 1.15, 1.75].map((y, row) =>
          [0, 1, 2, 3].map((col) => (
            <mesh key={`${row}-${col}`} geometry={box} position={[-0.4 + col * 0.27, y + 0.18, 0.12]} scale={[0.18, 0.36, 0.3]}>
              <Flat color={['#ef476f', '#118ab2', '#ffd166', '#06d6a0'][(row + col) % 4]!} />
            </mesh>
          )),
        )}
      </group>
      {/* plant */}
      <group position={[4.4, 0, -4.2]}>
        <mesh geometry={pot} position={[0, 0.16, 0]} castShadow>
          <Flat color="#e07a5f" />
        </mesh>
        <mesh geometry={leaf} position={[0, 0.62, 0]} scale={[1, 1.2, 1]} castShadow>
          <Flat color="#52b788" />
        </mesh>
      </group>
    </group>
  );
});

function labelPosition(label: SceneLabel, objects: SceneObject[]): [number, number, number] {
  if (label.targetId) {
    const targets = objects.filter((object) => object.id === label.targetId || object.groupId === label.targetId);
    if (targets.length) {
      const top = Math.max(...targets.map((object) => object.position.y + getAsset(object.assetId).height * object.scale));
      const x = targets.reduce((sum, object) => sum + object.position.x, 0) / targets.length;
      const z = targets.reduce((sum, object) => sum + object.position.z, 0) / targets.length;
      return [x, top + 0.7, z];
    }
  }
  const p = label.position ?? { x: 0, y: 2, z: 0 };
  return [p.x, p.y, p.z];
}

export function LearningRoom({ scene, theme, title }: { scene: SceneSnapshot; theme: PalaceTheme; title: string }) {
  const labels = useMemo(() => scene.labels.map((label) => ({ label, position: labelPosition(label, scene.objects) })), [scene.labels, scene.objects]);
  return (
    <group>
      <RoomShell theme={theme} />
      <Html position={[-1.6, 3.9, -4.85]} transform distanceFactor={6} zIndexRange={[5, 0]} wrapperClass="mp-html">
        <div className="mp-room-sign">{title}</div>
      </Html>
      {scene.objects.map((object) => (
        <SceneObjectView key={object.id} object={object} gravity={scene.environment.gravity} />
      ))}
      {labels.map(({ label, position }) => (
        <Html key={label.id} position={position} center zIndexRange={[16, 0]} wrapperClass="mp-html">
          <div className="mp-scene-label">{label.text}</div>
        </Html>
      ))}
    </group>
  );
}
