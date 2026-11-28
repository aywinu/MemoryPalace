import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { hashString, seededRandom } from '../palaces/themes';
import type { HexTile } from './hex-layout';

const blade = new THREE.PlaneGeometry(0.065, 0.34, 1, 4);
blade.translate(0, 0.17, 0);
const positions = blade.getAttribute('position');
for (let i = 0; i < positions.count; i++) positions.setX(i, positions.getX(i) * (1 - positions.getY(i) / 0.38));
blade.computeVertexNormals();
/** Thousands of tapered, lit blades in one draw; wind bends tips, never roots. */
export function Grass({ tiles, seed, low }: { tiles: HexTile[]; seed: number; low: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const candidates = useMemo(() => tiles.filter((t) => t.kind === 'grass' && (Math.abs(t.x) > 2.8 || t.z < -2.8 || t.z > 3)), [tiles]);
  const density = low ? 16 : 180;
  const count = candidates.length * density;
  const time = useMemo(() => ({ value: 0 }), []);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#8cae58', roughness: 0.85, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.windTime = time;
      shader.vertexShader = `uniform float windTime; varying float grassHeight;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        grassHeight = position.y / 0.34;
        vec3 root = instanceMatrix[3].xyz;
        float gust = sin(windTime * 1.6 + root.x * 1.1 + root.z * 0.7);
        transformed.x += gust * grassHeight * grassHeight * 0.11;
        transformed.z += cos(windTime + root.x) * grassHeight * grassHeight * 0.04;`);
      shader.fragmentShader = `varying float grassHeight;\n${shader.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(0.42,0.62,0.5), vec3(1.25,1.15,0.72), grassHeight);');
    };
    m.customProgramCacheKey = () => 'palace-grass-v1';
    return m;
  }, [time]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    const dummy = new THREE.Object3D();
    for (let t = 0; t < candidates.length; t++) {
      const tile = candidates[t]!;
      const random = seededRandom(hashString(`${seed}:${tile.id}:grass`));
      for (let bladeIndex = 0; bladeIndex < density; bladeIndex++) {
        const i = t * density + bladeIndex;
        const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * 0.53;
        dummy.position.set(tile.x + Math.cos(angle) * radius, 0.305, tile.z + Math.sin(angle) * radius);
        dummy.rotation.set(0, random() * Math.PI * 2, 0);
        dummy.scale.setScalar(0.5 + random() * 0.9);
        dummy.updateMatrix(); mesh.current.setMatrixAt(i, dummy.matrix);
      }
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [candidates, seed, density, count]);
  useFrame(({ clock }) => { time.value = clock.elapsedTime; });
  return <instancedMesh ref={mesh} args={[blade, material, count]} receiveShadow={!low} />;
}
