import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { reducedMotion, transitionOpacity } from '../cameras/camera-director';
const plane = new THREE.PlaneGeometry(2, 2);
const vertexShader = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const fragmentShader = 'uniform float opacity; void main() { gl_FragColor = vec4(0.96, 0.91, 0.82, opacity); }';
/** Fade up after the door approach, cut under full cover, then reveal the room. */
export function RoomTransition({ inRoom, departing = false }: { inRoom: boolean; departing?: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const first = useRef(true);
  const elapsed = useRef(10);
  const uniforms = useRef({ opacity: { value: 0 } });
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    elapsed.current = reducedMotion() ? 10 : 0;
  }, [inRoom, departing]);
  useFrame((_, dt) => {
    elapsed.current += dt;
    const opacity = elapsed.current > 5 ? 0 : transitionOpacity(elapsed.current, departing);
    uniforms.current.opacity.value = opacity;
    if (mesh.current) mesh.current.visible = opacity > 0.001;
  });
  return <mesh ref={mesh} geometry={plane} visible={false} frustumCulled={false} renderOrder={10000} raycast={() => {}}>
    <shaderMaterial uniforms={uniforms.current} vertexShader={vertexShader} fragmentShader={fragmentShader} transparent depthTest={false} depthWrite={false} toneMapped={false} />
  </mesh>;
}
