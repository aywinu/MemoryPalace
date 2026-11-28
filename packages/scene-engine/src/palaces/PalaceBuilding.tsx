import { memo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BuildingConfig, BuildingModule } from '@memory-palace/shared';
import { GrowIn } from '../animations/GrowIn';
import type { PalaceTheme } from './themes';

/**
 * Modular, Sims-like low-poly building rendered from a BuildingConfig
 * (deriveBuildingConfig in @memory-palace/shared). Every module is keyed by
 * its stable id, so a palace that grows only animates the new pieces.
 */

export const FLOOR_HEIGHT = 1.05;
const WIDTH = 2.5;
const DEPTH = 2.0;

const box = new THREE.BoxGeometry(1, 1, 1);
const pyramid = new THREE.ConeGeometry(0.75, 1, 4);
const prism = new THREE.CylinderGeometry(0.5, 0.5, 1, 3);
const dome = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const sphere = new THREE.SphereGeometry(0.5, 8, 6);
const octahedron = new THREE.OctahedronGeometry(0.35, 0);
const flag = new THREE.PlaneGeometry(0.5, 0.32);

function Std({ color, emissive, transparent = false, opacity = 1 }: { color: string; emissive?: string; transparent?: boolean; opacity?: number }) {
  return (
    <meshStandardMaterial
      color={color}
      flatShading
      roughness={0.8}
      emissive={emissive ?? '#000000'}
      emissiveIntensity={emissive ? 0.6 : 0}
      transparent={transparent}
      opacity={opacity}
    />
  );
}

function Windows({ count, y, width, depth, theme }: { count: number; y: number; width: number; depth: number; theme: PalaceTheme }) {
  const spacing = width / (count + 1);
  return (
    <group>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[-width / 2 + spacing * (i + 1), y, depth / 2 + 0.01]}>
          <mesh geometry={box} scale={[0.36, 0.42, 0.04]}>
            <Std color={theme.trim} />
          </mesh>
          <mesh geometry={box} scale={[0.28, 0.34, 0.05]}>
            <Std color={theme.window} emissive={theme.window} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Floor({ index, config, theme }: { index: number; config: BuildingConfig; theme: PalaceTheme }) {
  const inset = Math.pow(0.95, index);
  const width = WIDTH * inset;
  const depth = DEPTH * inset;
  const y = index * FLOOR_HEIGHT;
  return (
    <group position={[0, y, 0]}>
      <mesh geometry={box} position={[0, FLOOR_HEIGHT / 2, 0]} scale={[width, FLOOR_HEIGHT, depth]} castShadow receiveShadow>
        <Std color={theme.wall} />
      </mesh>
      {/* trim band between floors */}
      <mesh geometry={box} position={[0, FLOOR_HEIGHT - 0.03, 0]} scale={[width + 0.08, 0.07, depth + 0.08]}>
        <Std color={theme.trim} />
      </mesh>
      <Windows count={config.windowsPerFloor} y={FLOOR_HEIGHT * 0.55} width={width} depth={depth} theme={theme} />
      {index === 0 && (
        <group position={[0, 0, depth / 2 + 0.02]}>
          <mesh geometry={box} position={[0, 0.36, 0]} scale={[0.46, 0.72, 0.06]}>
            <Std color={theme.roof} />
          </mesh>
          <mesh geometry={box} position={[0, 0.02, 0.18]} scale={[0.8, 0.04, 0.36]}>
            <Std color={theme.trim} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function Roof({ config, theme }: { config: BuildingConfig; theme: PalaceTheme }) {
  const y = config.floors * FLOOR_HEIGHT;
  const inset = Math.pow(0.95, config.floors - 1);
  const width = WIDTH * inset;
  const depth = DEPTH * inset;
  switch (config.roofStyle) {
    case 'spire':
      return (
        <group position={[0, y, 0]}>
          <mesh geometry={pyramid} position={[0, 0.7, 0]} rotation={[0, Math.PI / 4, 0]} scale={[width * 0.95, 1.4, depth * 1.1]} castShadow>
            <Std color={theme.roof} />
          </mesh>
          <mesh geometry={sphere} position={[0, 1.55, 0]} scale={0.28}>
            <Std color={theme.accent} emissive={theme.accent} />
          </mesh>
        </group>
      );
    case 'dome':
      return (
        <group position={[0, y, 0]}>
          <mesh geometry={box} position={[0, 0.05, 0]} scale={[width + 0.1, 0.1, depth + 0.1]}>
            <Std color={theme.trim} />
          </mesh>
          <mesh geometry={dome} position={[0, 0.1, 0]} scale={[Math.min(width, depth) * 0.48, Math.min(width, depth) * 0.42, Math.min(width, depth) * 0.48]} castShadow>
            <Std color={theme.roof} />
          </mesh>
          {/* telescope */}
          <mesh geometry={cylinder} position={[0.25, 0.75, 0.1]} rotation={[0.5, 0, -0.6]} scale={[0.14, 0.7, 0.14]}>
            <Std color="#dfe6e9" />
          </mesh>
        </group>
      );
    case 'flat':
      return (
        <group position={[0, y, 0]}>
          <mesh geometry={box} position={[0, 0.08, 0]} scale={[width + 0.12, 0.16, depth + 0.12]} castShadow>
            <Std color={theme.roof} />
          </mesh>
          <mesh geometry={cylinder} position={[-0.6, 0.6, -0.3]} scale={[0.04, 1, 0.04]}>
            <Std color="#b2bec3" />
          </mesh>
          <mesh geometry={sphere} position={[-0.6, 1.12, -0.3]} scale={0.12}>
            <Std color={theme.accent} emissive={theme.accent} />
          </mesh>
          <mesh geometry={dome} position={[0.55, 0.35, 0.2]} rotation={[-0.9, 0, 0]} scale={0.32}>
            <Std color="#f5f6fa" />
          </mesh>
        </group>
      );
    case 'battlement':
      return (
        <group position={[0, y, 0]}>
          <mesh geometry={box} position={[0, 0.06, 0]} scale={[width + 0.1, 0.12, depth + 0.1]}>
            <Std color={theme.wall} />
          </mesh>
          {Array.from({ length: 5 }, (_, i) =>
            [-1, 1].map((side) => (
              <mesh key={`${i}-${side}`} geometry={box} position={[-width / 2 + (i * width) / 4, 0.25, (side * depth) / 2]} scale={0.26}>
                <Std color={theme.wall} />
              </mesh>
            )),
          )}
        </group>
      );
    case 'glass':
      return (
        <mesh geometry={pyramid} position={[0, y + 0.55, 0]} rotation={[0, Math.PI / 4, 0]} scale={[width, 1.1, depth * 1.15]}>
          <Std color={theme.roof} transparent opacity={0.7} emissive={theme.window} />
        </mesh>
      );
    case 'gable':
    default:
      return (
        <mesh geometry={prism} position={[0, y + 0.42, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.95, width + 0.25, depth * 1.25]} castShadow>
          <Std color={theme.roof} />
        </mesh>
      );
  }
}

function Wing({ side, theme }: { side: number; theme: PalaceTheme }) {
  const x = side * (WIDTH / 2 + 0.62);
  return (
    <group position={[x, 0, 0.1]}>
      <mesh geometry={box} position={[0, 0.5, 0]} scale={[1.25, 1, 1.5]} castShadow receiveShadow>
        <Std color={theme.wall} />
      </mesh>
      <mesh geometry={prism} position={[0, 1.28, 0]} rotation={[Math.PI / 2, Math.PI / 2, 0]} scale={[0.7, 1.7, 1.45]} castShadow>
        <Std color={theme.roof} />
      </mesh>
      <mesh geometry={box} position={[0, 0.55, 0.76]} scale={[0.32, 0.38, 0.04]}>
        <Std color={theme.window} emissive={theme.window} />
      </mesh>
    </group>
  );
}

function Tower({ floors, theme }: { floors: number; theme: PalaceTheme }) {
  const height = floors * FLOOR_HEIGHT + 1.1;
  return (
    <group position={[-WIDTH / 2 + 0.1, 0, -DEPTH / 2 + 0.1]}>
      <mesh geometry={cylinder} position={[0, height / 2, 0]} scale={[0.85, height, 0.85]} castShadow>
        <Std color={theme.wall} />
      </mesh>
      <mesh geometry={pyramid} position={[0, height + 0.5, 0]} scale={[0.85, 1, 0.85]} castShadow>
        <Std color={theme.roof} />
      </mesh>
      <mesh geometry={box} position={[0, height - 0.45, 0.43]} scale={[0.2, 0.3, 0.04]}>
        <Std color={theme.window} emissive={theme.window} />
      </mesh>
    </group>
  );
}

function Crystal({ y, color }: { y: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime * 0.8;
    ref.current.position.y = y + Math.sin(clock.elapsedTime * 1.5) * 0.12;
  });
  return (
    <mesh ref={ref} geometry={octahedron} position={[0, y, 0]}>
      <Std color={color} emissive={color} />
    </mesh>
  );
}

function Decoration({ module, config, theme }: { module: BuildingModule; config: BuildingConfig; theme: PalaceTheme }) {
  const front = DEPTH / 2 + 0.9;
  switch (module.decoration) {
    case 'garden':
      return (
        <group position={[0, 0, front]}>
          {[-1.3, -0.95, 0.95, 1.3].map((x, i) => (
            <mesh key={x} geometry={sphere} position={[x, 0.18, i % 2 ? 0.1 : -0.15]} scale={[0.42, 0.36, 0.42]} castShadow>
              <Std color={i % 2 ? '#52b788' : '#74c69d'} />
            </mesh>
          ))}
          {[-1.1, 1.1].map((x) => (
            <mesh key={x} geometry={sphere} position={[x, 0.36, 0.2]} scale={0.1}>
              <Std color={theme.accent} />
            </mesh>
          ))}
        </group>
      );
    case 'banner':
      return (
        <group position={[WIDTH / 2 + 0.25, 0, DEPTH / 2 + 0.25]}>
          <mesh geometry={cylinder} position={[0, 0.9, 0]} scale={[0.04, 1.8, 0.04]}>
            <Std color="#dfe6e9" />
          </mesh>
          <mesh geometry={flag} position={[0.26, 1.6, 0]}>
            <meshStandardMaterial color={theme.accent} side={THREE.DoubleSide} flatShading />
          </mesh>
        </group>
      );
    case 'lanterns':
      return (
        <group>
          {[-WIDTH / 2 - 0.2, WIDTH / 2 + 0.2].map((x) => (
            <group key={x} position={[x, 0, DEPTH / 2 + 0.5]}>
              <mesh geometry={cylinder} position={[0, 0.35, 0]} scale={[0.04, 0.7, 0.04]}>
                <Std color="#636e72" />
              </mesh>
              <mesh geometry={sphere} position={[0, 0.78, 0]} scale={0.18}>
                <Std color="#ffe8a3" emissive="#ffd166" />
              </mesh>
            </group>
          ))}
        </group>
      );
    case 'fountain':
      return (
        <group position={[-1.9, 0, front + 0.2]}>
          <mesh geometry={cylinder} position={[0, 0.12, 0]} scale={[0.9, 0.24, 0.9]}>
            <Std color="#dfe6e9" />
          </mesh>
          <mesh geometry={cylinder} position={[0, 0.22, 0]} scale={[0.75, 0.06, 0.75]}>
            <Std color="#74c0fc" emissive="#4dabf7" />
          </mesh>
          <mesh geometry={cylinder} position={[0, 0.45, 0]} scale={[0.12, 0.5, 0.12]}>
            <Std color="#dfe6e9" />
          </mesh>
        </group>
      );
    case 'crystal':
      return <Crystal y={config.floors * FLOOR_HEIGHT + 2.3} color={theme.accent} />;
    default:
      return null;
  }
}

export const PalaceBuilding = memo(function PalaceBuilding({ config, theme }: { config: BuildingConfig; theme: PalaceTheme }) {
  return (
    <group>
      {config.modules.map((module, order) => {
        let content: ReactNode = null;
        switch (module.kind) {
          case 'base':
            content = <Floor index={0} config={config} theme={theme} />;
            break;
          case 'floor':
            content = <Floor index={module.index} config={config} theme={theme} />;
            break;
          case 'wing':
            content = <Wing side={module.index} theme={theme} />;
            break;
          case 'tower':
            content = <Tower floors={config.floors} theme={theme} />;
            break;
          case 'roof':
            content = <Roof config={config} theme={theme} />;
            break;
          case 'decoration':
            content = <Decoration module={module} config={config} theme={theme} />;
            break;
        }
        return (
          <GrowIn key={module.id} delay={order * 0.08}>
            {content}
          </GrowIn>
        );
      })}
    </group>
  );
});
