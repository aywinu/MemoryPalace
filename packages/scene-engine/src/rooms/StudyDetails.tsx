import { memo } from 'react';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PalaceTheme } from '../palaces/themes';

const box = new RoundedBoxGeometry(1, 1, 1, 3, 0.04);
const wood = new THREE.MeshStandardMaterial({ color: '#b98761', roughness: 0.85, flatShading: false });
const cream = new THREE.MeshStandardMaterial({ color: '#fff1d9', roughness: 0.9 });
const brass = new THREE.MeshStandardMaterial({ color: '#c4a16a', metalness: 0.25, roughness: 0.65 });
const paper = new THREE.MeshStandardMaterial({ color: '#fff9e9', roughness: 1 });
const glow = new THREE.MeshBasicMaterial({ color: '#fff0b6', transparent: true, opacity: 0.17, depthWrite: false, blending: THREE.AdditiveBlending });

/** Furniture stays behind the lesson stage; there is no hidden lesson/UI state here. */
export const StudyDetails = memo(function StudyDetails({ theme, low }: { theme: PalaceTheme; low: boolean }) {
  return <group>
    {/* Warm projected window panes on the floor (the window itself lives in CozyStudy). */}
    {!low && [0, 1].map((i) => <mesh key={i} material={glow} rotation={[-Math.PI / 2, 0, -0.25]} position={[0.9 + i * 1.15, 0.012, -2.5]} raycast={() => {}}><planeGeometry args={[1, 2.9]} /></mesh>)}
    <group position={[1.8, 0, -3.85]}>
      <mesh geometry={box} material={wood} position={[0, 0.95, 0]} scale={[2.6, 0.14, 0.95]} castShadow={!low} receiveShadow={!low} />
      {[-1.08, 1.08].flatMap((x) => [-0.32, 0.32].map((z) => <mesh key={`${x}:${z}`} geometry={box} material={wood} position={[x, 0.45, z]} scale={[0.11, 0.9, 0.11]} castShadow={!low} />))}
      <mesh geometry={box} material={cream} position={[0.72, 0.76, 0.02]} scale={[0.8, 0.25, 0.77]} />
      <mesh geometry={box} material={brass} position={[0.72, 0.76, 0.42]} scale={[0.2, 0.035, 0.035]} />
      {/* Open notebook, pencil, stacked books. */}
      {[-1, 1].map((side) => <mesh key={side} geometry={box} material={paper} position={[side * 0.19 - 0.2, 1.04, 0.1]} scale={[0.37, 0.04, 0.46]} rotation={[0, 0, side * -0.06]} />)}
      <mesh geometry={box} material={brass} position={[-0.2, 1.073, 0.12]} scale={[0.015, 0.015, 0.38]} rotation={[0, -0.3, 0]} />
      {[0, 1, 2].map((i) => <mesh key={i} geometry={box} position={[0.78, 1.05 + i * 0.075, -0.12]} scale={[0.45, 0.065, 0.36]} rotation={[0, i * 0.15 - 0.15, 0]}><meshStandardMaterial color={['#8eafa6', '#d9a18f', '#a4b5d0'][i]} roughness={0.9} /></mesh>)}
      <group position={[-1, 1.03, -0.18]}>
        <mesh material={brass} position={[0, 0.22, 0]}><cylinderGeometry args={[0.025, 0.025, 0.44, 6]} /></mesh>
        <mesh material={brass}><cylinderGeometry args={[0.16, 0.18, 0.04, 12]} /></mesh>
        <mesh position={[0, 0.47, 0]}><coneGeometry args={[0.24, 0.26, 12, 1, true]} /><meshStandardMaterial color="#f5d69c" emissive="#ffc76b" emissiveIntensity={0.25} side={THREE.DoubleSide} /></mesh>
      </group>
    </group>
    {/* Tucked-in reading chair, clear of the central rug. */}
    <group position={[1.8, 0, -2.95]}>
      <mesh geometry={box} material={wood} position={[0, 0.47, 0]} scale={[0.7, 0.11, 0.65]} castShadow={!low} />
      <mesh geometry={box} position={[0, 0.56, 0]} scale={[0.62, 0.09, 0.57]}><meshStandardMaterial color={theme.roof} roughness={1} /></mesh>
      <mesh geometry={box} material={wood} position={[0, 0.83, 0.28]} scale={[0.7, 0.55, 0.08]} />
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <mesh key={`${x}:${z}`} geometry={box} material={wood} position={[x * 0.26, 0.23, z * 0.23]} scale={[0.08, 0.46, 0.08]} />))}
    </group>
    {/* Thin stitched rug border, raised just above its top surface. */}
    {[2.88, 3.01].map((radius) => <mesh key={radius} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0.2]}><ringGeometry args={[radius, radius + 0.018, 64]} /><meshBasicMaterial color="#fff2d6" transparent opacity={0.6} depthWrite={false} /></mesh>)}
    {!low && <Sparkles count={14} scale={[6, 3, 3]} position={[0.8, 1.7, -2.4]} size={1.8} speed={0.15} opacity={0.3} color="#ffdfa8" />}
  </group>;
});
