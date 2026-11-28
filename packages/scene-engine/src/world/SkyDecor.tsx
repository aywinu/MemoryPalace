import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seededRandom } from '../palaces/themes';
import { ModelFallback } from '../models/Model';
import { KayInstances } from '../models/KayModel';
import { KAY } from '../models/kaykit-catalog';

const plane = new THREE.PlaneGeometry(1, 1);
const cloudVertex = `varying vec2 vUv; varying float shade; uniform float time;
void main(){
 vUv=uv; vec4 center=instanceMatrix*vec4(0.,0.,0.,1.);
 center.x += sin(time*.025+center.z)*1.7;
 shade = .5+.5*sin(center.x+center.z);
 vec4 mv=modelViewMatrix*center;
 mv.xy += position.xy*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
 gl_Position=projectionMatrix*mv;
}`;
const cloudFragment = `varying vec2 vUv; varying float shade; uniform float night;
float puff(vec2 p, vec2 c,float s){return exp(-dot(p-c,p-c)*s);}
void main(){
 vec2 p=(vUv-.5)*2.;
 float d=puff(p,vec2(-.34,-.08),5.)+puff(p,vec2(.0,.14),7.)+puff(p,vec2(.38,-.04),6.);
 float a=smoothstep(.12,1.3,d)*.68;
 vec3 c=mix(vec3(.61,.72,.79),vec3(1.,.94,.84),clamp(vUv.y*.85+shade*.15,0.,1.));
 gl_FragColor=vec4(mix(c,c*vec3(.18,.24,.4),night),a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
/** Layered soft billboards provide volume without drei Cloud's CDN texture. */
export function CloudSea({ low = false, night = false }: { low?: boolean; night?: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const uniforms = useMemo(() => ({ time: { value: 0 }, night: { value: night ? 1 : 0 } }), [night]);
  const count = low ? 22 : 80;
  useLayoutEffect(() => {
    if (!mesh.current) return;
    const random = seededRandom(904), dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      dummy.position.set((random() - 0.5) * 115, -8 - random() * 8, -48 + random() * 85);
      dummy.scale.set(12 + random() * 16, 5 + random() * 5, 1);
      dummy.updateMatrix(); mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  }, [count]);
  useFrame(({ clock }) => { uniforms.time.value = clock.elapsedTime; });
  return <instancedMesh ref={mesh} args={[plane, undefined, count]} frustumCulled={false} renderOrder={-2} raycast={() => {}}>
    <shaderMaterial uniforms={uniforms} vertexShader={cloudVertex} fragmentShader={cloudFragment} transparent depthWrite={false} />
  </instancedMesh>;
}
export function SkyDecor({ active = true, low = false, night = false }: { active?: boolean; low?: boolean; night?: boolean }) {
  const clouds = useRef<THREE.Group>(null);
  const placements = useMemo(() => {
    const random = seededRandom(42);
    return Array.from({ length: low ? 4 : 10 }, (_, i) => ({ id: `cloud-${i}`, position: [(random() - 0.5) * 50, -3.5 - random() * 2, -20 + random() * 30] as [number, number, number], scale: 1.1 + random() * 1.8, rotation: random() * 6 }));
  }, [low]);
  useFrame(({ clock }) => { if (active && clouds.current) clouds.current.position.x = Math.sin(clock.elapsedTime * 0.025) * 3; });
  return <>
    <CloudSea low={low} night={night} />
    <group ref={clouds}><ModelFallback fallback={null}><KayInstances path={KAY.cloud} placements={placements} low /></ModelFallback></group>
  </>;
}
