import { ModelFallback } from '../models/Model';
import { KayModel } from '../models/KayModel';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PalaceTheme } from '../palaces/themes';
import { seededRandom } from '../palaces/themes';
import { WoodFloor } from './WoodFloor';
import { TextSprite } from '../labels/TextSprite';

/**
 * The learning room shell: a cozy magical study. Floor 11×10 m centred on the
 * origin, back wall at z = −5, left wall at x = −5.5; the right and front sides
 * stay open toward the camera. The lesson stage (rug, centre) is kept clear.
 */

const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.03);
const plainBox = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 24);
const sphere = new THREE.SphereGeometry(1, 32, 20);
const flame = new THREE.ConeGeometry(1, 2.2, 12);

const darkWood = new THREE.MeshStandardMaterial({ color: '#6e4a32', roughness: 0.8 });
const midWood = new THREE.MeshStandardMaterial({ color: '#9a6a46', roughness: 0.75 });
const brass = new THREE.MeshStandardMaterial({ color: '#c9a35c', metalness: 0.6, roughness: 0.35 });
const stone = new THREE.MeshStandardMaterial({ color: '#9c8f86', roughness: 0.95 });
const wax = new THREE.MeshStandardMaterial({ color: '#fff3dc', roughness: 0.6 });
const flameMat = new THREE.MeshBasicMaterial({ color: '#ffcf6b', toneMapped: false });
const emberMat = new THREE.MeshStandardMaterial({ color: '#ff7a2f', emissive: '#ff5a1f', emissiveIntensity: 2.2, toneMapped: false });
const chalkboard = new THREE.MeshStandardMaterial({ color: '#2f4a3e', roughness: 1 });
const ocean = new THREE.MeshStandardMaterial({ color: '#3d8bd6', roughness: 0.5 });
const leaf = new THREE.MeshStandardMaterial({ color: '#4caf6e', roughness: 0.8 });
const terracotta = new THREE.MeshStandardMaterial({ color: '#d0714f', roughness: 0.85 });

const BOOK_COLORS = ['#8c2f39', '#2d6a4f', '#1d3557', '#b5838d', '#e9c46a', '#6d597a', '#3a86ff', '#c1121f', '#606c38', '#bc6c25'];

/** Instanced books for a shelf unit: varied heights, widths, tilt and colour. */
function Books({ seed, shelves, width, depth, origin }: { seed: number; shelves: number[]; width: number; depth: number; origin: [number, number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const books = useMemo(() => {
    const random = seededRandom(seed);
    const list: Array<{ x: number; y: number; w: number; h: number; tilt: number; color: string }> = [];
    for (const y of shelves) {
      let x = -width / 2 + 0.04;
      while (x < width / 2 - 0.08) {
        const w = 0.05 + random() * 0.06;
        const h = 0.24 + random() * 0.14;
        const gap = random() < 0.08 ? 0.12 : 0.004;
        const tilt = random() < 0.1 ? 0.25 : 0;
        list.push({ x: x + w / 2, y: y + h / 2, w, h, tilt, color: BOOK_COLORS[Math.floor(random() * BOOK_COLORS.length)]! });
        x += w + gap;
      }
    }
    return list;
  }, [seed, shelves, width]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Object3D();
    const c = new THREE.Color();
    books.forEach((b, i) => {
      m.position.set(origin[0] + b.x, origin[1] + b.y, origin[2]);
      m.rotation.set(0, 0, b.tilt);
      m.scale.set(b.w, b.h, depth * 0.85);
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
      mesh.setColorAt(i, c.set(b.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [books, origin, depth]);

  return (
    <instancedMesh ref={ref} args={[box, undefined, books.length]} castShadow receiveShadow>
      <meshStandardMaterial roughness={0.75} />
    </instancedMesh>
  );
}

function Bookcase({ position, rotationY = 0, seed }: { position: [number, number, number]; rotationY?: number; seed: number }) {
  const width = 1.7, height = 3.1, depth = 0.42;
  const shelves = [0.12, 0.82, 1.52, 2.22];
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={plainBox} material={darkWood} position={[0, height / 2, -depth / 2 + 0.02]} scale={[width, height, 0.04]} receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={box} material={midWood} position={[(s * width) / 2, height / 2, 0]} scale={[0.08, height, depth]} castShadow />
      ))}
      {[...shelves.map((y) => y - 0.03), height - 0.04].map((y) => (
        <mesh key={y} geometry={box} material={midWood} position={[0, y, 0]} scale={[width, 0.06, depth]} castShadow receiveShadow />
      ))}
      <mesh geometry={box} material={darkWood} position={[0, height + 0.06, 0.02]} scale={[width + 0.18, 0.12, depth + 0.08]} />
      <Books seed={seed} shelves={shelves} width={width - 0.12} depth={depth} origin={[0, 0, 0.02]} />
    </group>
  );
}

/** A candle whose flame and light flicker (one shared point light per cluster). */
function Candles({ position, count = 3, light = true, phase = 0 }: { position: [number, number, number]; count?: number; light?: boolean; phase?: number }) {
  const lightRef = useRef<THREE.PointLight>(null);
  const flames = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    const f = 0.85 + Math.sin(t * 13) * 0.06 + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 23) * 0.03;
    if (lightRef.current) lightRef.current.intensity = 2.2 * f;
    flames.current?.children.forEach((c, i) => c.scale.set(0.035, 0.035 * (0.9 + Math.sin(t * 17 + i * 2) * 0.12), 0.035));
  });
  const heights = [0.32, 0.22, 0.27, 0.18];
  return (
    <group position={position}>
      <group ref={flames}>
        {Array.from({ length: count }, (_, i) => (
          <mesh key={i} geometry={flame} material={flameMat} position={[(i - (count - 1) / 2) * 0.11, heights[i % 4]! + 0.05, (i % 2) * 0.05]} scale={0.035} />
        ))}
      </group>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} geometry={cyl} material={wax} position={[(i - (count - 1) / 2) * 0.11, heights[i % 4]! / 2, (i % 2) * 0.05]} scale={[0.035, heights[i % 4]!, 0.035]} castShadow />
      ))}
      {light && <pointLight ref={lightRef} position={[0, 0.45, 0]} color="#ffb45e" intensity={2.2} distance={4.5} decay={2} />}
    </group>
  );
}

function Fireplace({ position }: { position: [number, number, number] }) {
  const glow = useRef<THREE.PointLight>(null);
  const embers = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (glow.current) glow.current.intensity = 3.2 + Math.sin(t * 9) * 0.5 + Math.sin(t * 3.7) * 0.4;
    embers.current?.children.forEach((c, i) => {
      c.scale.y = 0.18 + Math.abs(Math.sin(t * (3 + i) + i)) * 0.22;
    });
  });
  return (
    <group position={position} rotation={[0, Math.PI / 2, 0]}>
      <mesh geometry={box} material={stone} position={[0, 0.75, 0]} scale={[1.9, 1.5, 0.5]} castShadow receiveShadow />
      <mesh geometry={plainBox} position={[0, 0.5, 0.2]} scale={[1.05, 0.8, 0.2]}>
        <meshStandardMaterial color="#1c1410" roughness={1} />
      </mesh>
      <mesh geometry={box} material={darkWood} position={[0, 1.55, 0.08]} scale={[2.2, 0.12, 0.62]} castShadow />
      <group ref={embers} position={[0, 0.16, 0.25]}>
        {[-0.28, -0.1, 0.08, 0.26].map((x, i) => (
          <mesh key={x} geometry={flame} material={i % 2 ? flameMat : emberMat} position={[x, 0.12, 0]} scale={[0.09, 0.3, 0.09]} />
        ))}
      </group>
      <pointLight ref={glow} position={[0, 0.5, 0.7]} color="#ff8a3d" intensity={3.2} distance={6} decay={2} />
      <Candles position={[-0.7, 1.61, 0.1]} count={2} light={false} phase={1.3} />
      {/* small framed picture above the mantel */}
      <mesh geometry={box} material={brass} position={[0.35, 2.1, 0.02]} scale={[0.7, 0.5, 0.04]} />
      <mesh geometry={plainBox} position={[0.35, 2.1, 0.05]} scale={[0.6, 0.4, 0.01]}>
        <meshStandardMaterial color="#e8b87a" emissive="#ffcf8a" emissiveIntensity={0.15} />
      </mesh>
    </group>
  );
}

function Globe({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.25;
  });
  return (
    <group position={position}>
      <mesh geometry={cyl} material={darkWood} position={[0, 0.4, 0]} scale={[0.05, 0.8, 0.05]} />
      <mesh geometry={cyl} material={darkWood} position={[0, 0.03, 0]} scale={[0.28, 0.06, 0.28]} />
      <mesh ref={ref} geometry={sphere} material={ocean} position={[0, 1.02, 0]} rotation={[0, 0, 0.41]} scale={0.3} castShadow />
      <mesh position={[0, 1.02, 0]} rotation={[0, 0, 0.41]}>
        <torusGeometry args={[0.34, 0.012, 8, 48]} />
        <primitive object={brass} attach="material" />
      </mesh>
    </group>
  );
}

function Plant({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const leaves = useMemo(() => {
    const r = seededRandom(Math.round(position[0] * 100 + position[2] * 10));
    return Array.from({ length: 7 }, () => ({ a: r() * Math.PI * 2, h: 0.5 + r() * 0.5, s: 0.16 + r() * 0.08 }));
  }, [position]);
  return (
    <group position={position} scale={scale}>
      <mesh geometry={cyl} material={terracotta} position={[0, 0.2, 0]} scale={[0.22, 0.4, 0.22]} castShadow />
      {leaves.map((l, i) => (
        <mesh key={i} geometry={sphere} material={leaf} position={[Math.cos(l.a) * 0.15, 0.4 + l.h * 0.6, Math.sin(l.a) * 0.15]} scale={[l.s, l.s * 1.6, l.s]} castShadow />
      ))}
    </group>
  );
}

function Lantern({ position, phase }: { position: [number, number, number]; phase: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.8 + phase) * 0.04;
  });
  return (
    <group ref={ref} position={position}>
      <mesh geometry={cyl} material={brass} position={[0, -0.4, 0]} scale={[0.008, 0.8, 0.008]} />
      <mesh geometry={box} material={brass} position={[0, -0.85, 0]} scale={[0.22, 0.04, 0.22]} />
      <mesh geometry={plainBox} position={[0, -1.0, 0]} scale={[0.18, 0.26, 0.18]}>
        <meshStandardMaterial color="#ffe1a0" emissive="#ffb347" emissiveIntensity={1.6} transparent opacity={0.9} toneMapped={false} />
      </mesh>
      <mesh geometry={box} material={brass} position={[0, -1.15, 0]} scale={[0.22, 0.04, 0.22]} />
    </group>
  );
}

export const CozyStudy = memo(function CozyStudy({ theme, low, night = false }: { theme: PalaceTheme; low: boolean; night?: boolean }) {
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: night ? '#25365e' : '#a8d7ff', emissive: night ? '#334877' : '#bfe1ff', emissiveIntensity: night ? 0.25 : 0.65, transparent: true, opacity: 0.9 }), [night]);
  useEffect(() => () => glass.dispose(), [glass]);
  const plaster = useMemo(() => new THREE.MeshStandardMaterial({ color: theme.roomWall, roughness: 0.95 }), [theme.roomWall]);
  const panel = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.floor).multiplyScalar(0.72), roughness: 0.8 }), [theme.floor]);
  const rugOuter = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.accent).lerp(new THREE.Color('#7a2e2e'), 0.45), roughness: 1 }), [theme.accent]);
  const rugInner = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.accent).lerp(new THREE.Color('#fff1d6'), 0.55), roughness: 1 }), [theme.accent]);

  return (
    <group>
      <WoodFloor color={theme.floor} />

      {/* Patterned round rug: the lesson stage. */}
      <mesh position={[0, 0.015, 0.2]} rotation={[-Math.PI / 2, 0, 0]} material={rugOuter} receiveShadow>
        <circleGeometry args={[3.15, 96]} />
      </mesh>
      <mesh position={[0, 0.02, 0.2]} rotation={[-Math.PI / 2, 0, 0]} material={rugInner} receiveShadow>
        <ringGeometry args={[0.5, 2.85, 96]} />
      </mesh>
      {[1.2, 2.0, 2.6].map((r) => (
        <mesh key={r} position={[0, 0.024, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[r, r + 0.05, 96]} />
          <primitive object={rugOuter} attach="material" />
        </mesh>
      ))}

      {/* Back wall: plaster above, wood wainscot below, crown moulding. */}
      <mesh geometry={plainBox} material={plaster} position={[0, 2.6, -5.05]} scale={[11.2, 5.2, 0.2]} receiveShadow />
      <mesh geometry={box} material={panel} position={[0, 0.6, -4.92]} scale={[11.1, 1.2, 0.08]} receiveShadow />
      <mesh geometry={box} material={midWood} position={[0, 1.22, -4.88]} scale={[11.1, 0.07, 0.12]} />
      <mesh geometry={box} material={midWood} position={[0, 5.1, -4.9]} scale={[11.1, 0.16, 0.18]} />
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} geometry={box} material={darkWood} position={[-4.8 + i * 1.2, 0.6, -4.87]} scale={[0.05, 1.05, 0.03]} />
      ))}

      {/* Left wall. */}
      <mesh geometry={plainBox} material={plaster} position={[-5.6, 2.6, 0]} scale={[0.2, 5.2, 10.2]} receiveShadow />
      <mesh geometry={box} material={panel} position={[-5.47, 0.6, 0]} scale={[0.08, 1.2, 10.1]} receiveShadow />
      <mesh geometry={box} material={midWood} position={[-5.43, 1.22, 0]} scale={[0.12, 0.07, 10.1]} />

      {/* Ceiling beams (the camera sees them at the top of the frame). */}
      {[-3.5, -1.2, 1.1].map((z) => (
        <mesh key={z} geometry={box} material={darkWood} position={[0, 5.0, z]} scale={[11.2, 0.28, 0.32]} castShadow />
      ))}

      {/* Large arched window with mullions and a deep sill (desk sits below it). */}
      <group position={[1.8, 2.95, -4.93]}>
        <mesh geometry={plainBox} material={glass} scale={[2.3, 1.8, 0.03]} />
        <mesh material={glass} position={[0, 0.9, 0]}>
          <circleGeometry args={[1.15, 48, 0, Math.PI]} />
        </mesh>
        <mesh geometry={box} material={midWood} position={[0, -0.95, 0.06]} scale={[2.6, 0.12, 0.3]} />
        <mesh geometry={box} material={midWood} position={[0, 0, 0.04]} scale={[0.07, 1.8, 0.06]} />
        <mesh geometry={box} material={midWood} position={[0, 0.2, 0.04]} scale={[2.3, 0.06, 0.06]} />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={box} material={midWood} position={[s * 1.18, 0, 0.04]} scale={[0.1, 1.9, 0.08]} />
        ))}
        <mesh position={[0, 0.9, 0.04]}>
          <torusGeometry args={[1.15, 0.05, 8, 48, Math.PI]} />
          <primitive object={midWood} attach="material" />
        </mesh>
      </group>

      {/* Tall bookcases along the left wall and in the back-left corner. */}
      <Bookcase position={[-5.25, 0, -2.6]} rotationY={Math.PI / 2} seed={11} />
      <Bookcase position={[-5.25, 0, -0.6]} rotationY={Math.PI / 2} seed={23} />
      <Bookcase position={[-3.6, 0, -4.75]} seed={37} />

      {/* Chalkboard on the back wall, right of the window. */}
      <group position={[4.2, 2.4, -4.9]}>
        <mesh geometry={box} material={darkWood} scale={[1.9, 1.25, 0.06]} />
        <mesh geometry={plainBox} material={chalkboard} position={[0, 0, 0.035]} scale={[1.75, 1.1, 0.01]} />
        <TextSprite text="Memory Palace" billboard={false} overlay={false} variant="tag" color="#f1f5f0" background="rgba(0,0,0,0)" position={[0, 0.25, 0.045]} height={0.2} />
        <TextSprite text="✦ learn · build · remember" billboard={false} overlay={false} variant="tag" color="#cfe3d4" background="rgba(0,0,0,0)" position={[0, -0.12, 0.045]} height={0.13} />
      </group>

      <Fireplace position={[-5.2, 0, 2.4]} />
      <Globe position={[3.9, 0, -2.4]} />
      {low ? <Plant position={[4.6, 0, -4.3]} scale={1.3} /> : <group position={[4.6, 0, -4.3]}><ModelFallback fallback={<Plant position={[0,0,0]} scale={1.3}/>}><KayModel path="/assets/models/quaternius/house_interior_pack/Houseplant_1.glb" height={1.3}/></ModelFallback></group>}
      <Plant position={[-4.6, 0, 3.8]} />
      <Candles position={[3.0, 1.96, -4.72]} count={3} light={!low} phase={0.4} />
      {!low && <Lantern position={[-2.4, 5.0, -1.2]} phase={0.3} />}
      {!low && <Lantern position={[2.6, 5.0, 1.1]} phase={1.7} />}

      {/* Warm interior bounce so the room never looks flat. */}
      <pointLight position={[0, 3.6, 1.5]} color="#ffd7a3" intensity={low ? 1.2 : 2.0} distance={12} decay={1.6} />
    </group>
  );
});
