import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';

const vertex = `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment = `uniform float time; uniform float falling; varying vec2 vUv;
void main(){
 float flow = sin(vUv.x*49. + sin(vUv.y*13.-time*3.))*0.5+0.5;
 float ripple = sin(vUv.y*65.+time*6.+sin(vUv.x*26.))*0.5+0.5;
 float foam = pow(mix(ripple,flow,falling),12.);
 vec3 c=mix(vec3(.12,.48,.53),vec3(.44,.78,.78),.45+flow*.3);
 c=mix(c,vec3(.91,.98,.9),foam*.65);
 float edge=smoothstep(0.,.08,vUv.x)*smoothstep(0.,.08,1.-vUv.x);
 gl_FragColor=vec4(c, mix(.88,edge*.8,falling));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
/** The same local shader paints the pond and scrolling ribbons. No image fetch. */
export function IslandWater({ low }: { low: boolean }) {
  const pond = useMemo(() => ({ time: { value: 0 }, falling: { value: 0 } }), []);
  const fall = useMemo(() => ({ time: { value: 0 }, falling: { value: 1 } }), []);
  useFrame(({ clock }) => { pond.time.value = fall.time.value = clock.elapsedTime; });
  return <group>
    <mesh position={[3.75, 0.325, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.58, 48]} /><shaderMaterial uniforms={pond} vertexShader={vertex} fragmentShader={fragment} transparent /></mesh>
    <mesh position={[4.08, 0.32, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.65, 0.65]} /><shaderMaterial uniforms={pond} vertexShader={vertex} fragmentShader={fragment} /></mesh>
    {/* Vertical sheet curls outward into three strands and disappears in mist. */}
    {[0, 1, 2].slice(0, low ? 1 : 3).map((i) => <mesh key={i} position={[4.35 + i * 0.07, -3.15 - i * 0.2, (i - 1) * 0.17]} rotation={[0, Math.PI / 2, -0.035 - i * 0.012]}>
      <planeGeometry args={[0.55 - i * 0.09, 7.1, 4, 32]} /><shaderMaterial uniforms={fall} vertexShader={vertex} fragmentShader={fragment} side={THREE.DoubleSide} transparent depthWrite={false} />
    </mesh>)}
    <Sparkles count={low ? 12 : 55} position={[4.4, -2.8, 0]} scale={[0.7, 6, 0.8]} size={low ? 2 : 3} speed={1.2} opacity={0.55} color="#e0fff1" />
    {!low && <Sparkles count={25} position={[4.5, -6.5, 0]} scale={[2.6, 1.2, 2]} size={22} speed={0.3} opacity={0.15} color="#e5f4ee" />}
  </group>;
}
