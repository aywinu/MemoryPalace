import { memo } from 'react';
import * as THREE from 'three';
import type { AssetId } from '@memory-palace/shared';
import { getAsset } from '../registry/asset-registry';

/**
 * Procedural low-poly meshes for every asset id. Geometries are created ONCE
 * at module level and shared by every instance (cheap on mobile). Each asset
 * sits on y=0 so the scene can place it directly on the floor.
 * To swap one for a GLB: see docs/SAMUEL.md §6 "Replacing a primitive with a model".
 */

const G = {
  appleBody: new THREE.SphereGeometry(0.17, 10, 8),
  stem: new THREE.CylinderGeometry(0.015, 0.02, 0.09, 5),
  leaf: new THREE.SphereGeometry(0.06, 6, 4),
  ball: new THREE.IcosahedronGeometry(0.2, 1),
  cube: new THREE.BoxGeometry(0.4, 0.4, 0.4),
  sphere: new THREE.IcosahedronGeometry(0.2, 0),
  basketBody: new THREE.CylinderGeometry(0.46, 0.34, 0.34, 10, 1, true),
  basketBottom: new THREE.CircleGeometry(0.34, 10),
  basketRim: new THREE.TorusGeometry(0.46, 0.035, 5, 14),
  capsule: new THREE.CapsuleGeometry(0.22, 0.38, 4, 8),
  head: new THREE.SphereGeometry(0.2, 10, 8),
  eye: new THREE.SphereGeometry(0.03, 6, 4),
  robotBody: new THREE.BoxGeometry(0.5, 0.5, 0.36),
  robotHead: new THREE.BoxGeometry(0.4, 0.3, 0.32),
  antenna: new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4),
  antennaTip: new THREE.SphereGeometry(0.04, 6, 4),
  leg: new THREE.BoxGeometry(0.12, 0.22, 0.14),
  trunk: new THREE.CylinderGeometry(0.07, 0.1, 0.5, 6),
  cone: new THREE.ConeGeometry(0.5, 0.7, 7),
  shaft: new THREE.CylinderGeometry(0.04, 0.04, 0.8, 6),
  arrowHead: new THREE.ConeGeometry(0.11, 0.24, 6),
  star: (() => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? 0.25 : 0.11;
      const angle = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
    geometry.center();
    return geometry;
  })(),
  parcel: new THREE.BoxGeometry(0.4, 0.34, 0.4),
  tape: new THREE.BoxGeometry(0.41, 0.35, 0.08),
  planet: new THREE.IcosahedronGeometry(0.45, 2),
  planetRing: new THREE.TorusGeometry(0.7, 0.04, 4, 28),
  platform: new THREE.CylinderGeometry(0.6, 0.66, 0.15, 6),
  axisX: new THREE.BoxGeometry(3, 0.04, 0.04),
  axisY: new THREE.BoxGeometry(0.04, 2, 0.04),
  axisTip: new THREE.ConeGeometry(0.06, 0.16, 6),
  gridLine: new THREE.BoxGeometry(0.01, 2, 0.01),
};

interface AssetMeshProps {
  assetId: AssetId;
  color?: string | undefined;
  highlighted?: boolean;
  highlightColor?: string | undefined;
}

function Mat({ color, emissive, flat = true, transparent = false, opacity = 1, side }: { color: string; emissive?: string | undefined; flat?: boolean; transparent?: boolean; opacity?: number; side?: THREE.Side }) {
  return (
    <meshStandardMaterial
      color={color}
      flatShading={flat}
      roughness={0.75}
      metalness={0.02}
      emissive={emissive ?? '#000000'}
      emissiveIntensity={emissive ? 0.45 : 0}
      transparent={transparent}
      opacity={opacity}
      {...(side !== undefined ? { side } : {})}
    />
  );
}

export const AssetMesh = memo(function AssetMesh({ assetId, color, highlighted = false, highlightColor }: AssetMeshProps) {
  const base = color ?? getAsset(assetId).defaultColor;
  const glow = highlighted ? (highlightColor ?? '#ffe066') : undefined;

  switch (assetId) {
    case 'apple':
      return (
        <group>
          <mesh geometry={G.appleBody} position={[0, 0.17, 0]} castShadow>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.stem} position={[0, 0.37, 0]}>
            <Mat color="#6b4f2a" />
          </mesh>
          <mesh geometry={G.leaf} position={[0.05, 0.38, 0]} scale={[1, 0.35, 0.6]} rotation={[0, 0, -0.5]}>
            <Mat color="#3fbf6a" />
          </mesh>
        </group>
      );
    case 'ball':
      return (
        <mesh geometry={G.ball} position={[0, 0.2, 0]} castShadow>
          <Mat color={base} emissive={glow} />
        </mesh>
      );
    case 'cube':
      return (
        <mesh geometry={G.cube} position={[0, 0.2, 0]} castShadow>
          <Mat color={base} emissive={glow} />
        </mesh>
      );
    case 'sphere':
      return (
        <mesh geometry={G.sphere} position={[0, 0.2, 0]} castShadow>
          <Mat color={base} emissive={glow} />
        </mesh>
      );
    case 'basket':
      return (
        <group>
          <mesh geometry={G.basketBody} position={[0, 0.17, 0]} castShadow>
            <Mat color={base} emissive={glow} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={G.basketBottom} position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <Mat color="#a86f3c" />
          </mesh>
          <mesh geometry={G.basketRim} position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <Mat color="#8a5a2b" emissive={glow} />
          </mesh>
        </group>
      );
    case 'character':
      return (
        <group>
          <mesh geometry={G.capsule} position={[0, 0.45, 0]} castShadow>
            <Mat color={base} emissive={glow} flat={false} />
          </mesh>
          <mesh geometry={G.head} position={[0, 0.92, 0]} castShadow>
            <Mat color="#ffd8b1" flat={false} />
          </mesh>
          <mesh geometry={G.eye} position={[-0.07, 0.95, 0.18]}>
            <Mat color="#2d3436" />
          </mesh>
          <mesh geometry={G.eye} position={[0.07, 0.95, 0.18]}>
            <Mat color="#2d3436" />
          </mesh>
        </group>
      );
    case 'robot':
      return (
        <group>
          <mesh geometry={G.leg} position={[-0.12, 0.11, 0]}>
            <Mat color="#8395a7" />
          </mesh>
          <mesh geometry={G.leg} position={[0.12, 0.11, 0]}>
            <Mat color="#8395a7" />
          </mesh>
          <mesh geometry={G.robotBody} position={[0, 0.47, 0]} castShadow>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.robotHead} position={[0, 0.88, 0]} castShadow>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.eye} position={[-0.08, 0.9, 0.165]} scale={1.4}>
            <Mat color="#00e5ff" emissive="#00e5ff" />
          </mesh>
          <mesh geometry={G.eye} position={[0.08, 0.9, 0.165]} scale={1.4}>
            <Mat color="#00e5ff" emissive="#00e5ff" />
          </mesh>
          <mesh geometry={G.antenna} position={[0, 1.1, 0]}>
            <Mat color="#576574" />
          </mesh>
          <mesh geometry={G.antennaTip} position={[0, 1.2, 0]}>
            <Mat color="#ff6b6b" emissive="#ff6b6b" />
          </mesh>
        </group>
      );
    case 'tree':
      return (
        <group>
          <mesh geometry={G.trunk} position={[0, 0.25, 0]} castShadow>
            <Mat color="#8d5a3b" />
          </mesh>
          <mesh geometry={G.cone} position={[0, 0.75, 0]} castShadow>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.cone} position={[0, 1.1, 0]} scale={0.75} castShadow>
            <Mat color={base} emissive={glow} />
          </mesh>
        </group>
      );
    case 'arrow':
      return (
        <group position={[0, 0.1, 0]}>
          <mesh geometry={G.shaft} rotation={[0, 0, -Math.PI / 2]}>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.arrowHead} position={[0.5, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <Mat color={base} emissive={glow} />
          </mesh>
        </group>
      );
    case 'star':
      return (
        <mesh geometry={G.star} position={[0, 0.27, 0]} castShadow>
          <Mat color={base} emissive={glow ?? '#ffb703'} />
        </mesh>
      );
    case 'box':
      return (
        <group>
          <mesh geometry={G.parcel} position={[0, 0.17, 0]} castShadow>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.tape} position={[0, 0.17, 0]}>
            <Mat color="#f1dca7" />
          </mesh>
        </group>
      );
    case 'planet':
      return (
        <group position={[0, 0.55, 0]}>
          <mesh geometry={G.planet} castShadow>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.planetRing} rotation={[Math.PI / 2.4, 0, 0]}>
            <Mat color="#ffd6a5" />
          </mesh>
        </group>
      );
    case 'platform':
      return (
        <mesh geometry={G.platform} position={[0, 0.075, 0]} receiveShadow>
          <Mat color={base} emissive={glow} />
        </mesh>
      );
    case 'graph-axes':
      return (
        <group>
          <mesh geometry={G.axisX} position={[1.5, 0.02, 0]}>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.axisY} position={[0, 1, 0]}>
            <Mat color={base} emissive={glow} />
          </mesh>
          <mesh geometry={G.axisTip} position={[3.05, 0.02, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <Mat color={base} />
          </mesh>
          <mesh geometry={G.axisTip} position={[0, 2.05, 0]}>
            <Mat color={base} />
          </mesh>
          {[0.5, 1, 1.5, 2, 2.5].map((x) => (
            <mesh key={x} geometry={G.gridLine} position={[x, 1, 0]}>
              <Mat color="#b2bec3" transparent opacity={0.5} />
            </mesh>
          ))}
        </group>
      );
  }
});
