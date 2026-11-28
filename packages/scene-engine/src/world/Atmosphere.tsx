import { useMemo } from 'react';
import type { TimeOfDay } from '@memory-palace/shared';
import { ATMOSPHERE_PRESETS } from './atmosphere-presets';
import { Environment, SoftShadows, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { ModelFallback } from '../models/Model';
import { WORLD_HDR } from '../models/kaykit-catalog';

const skyVertex = `varying vec3 direction; void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const skyFragment = `varying vec3 direction; uniform vec3 zenith; uniform vec3 horizon; uniform float night;
void main(){
 vec3 d=normalize(direction);
 float elevation=abs(d.y);
 vec3 c=mix(horizon,zenith,smoothstep(0.,.55,elevation));
 vec3 sd=normalize(vec3(-.55,.26,-.8)); float sun=max(0.,dot(d,sd));
 c+=vec3(1.,.65,.28)*pow(sun,18.)*.12*(1.-night);
 c+=mix(vec3(1.,.82,.51),vec3(.65,.8,1.),night)*smoothstep(.9992,.9998,sun)*1.5;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const shaftVertex = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const shaftFragment = `varying vec2 vUv;void main(){float a=pow(sin(vUv.x*3.14159),3.)*sin(vUv.y*3.14159)*.055;gl_FragColor=vec4(1.,.83,.5,a);}`;
export function LightShaft({ room = false }: { room?: boolean }) {
  return <mesh position={room ? [1.8, 1.6, -2.8] : [-13, 7, -17]} rotation={room ? [0.7, 0, 0] : [0.25, 0, -0.5]} raycast={() => {}}>
    <cylinderGeometry args={room ? [0.7, 1.6, 5, 32, 1, true] : [0.6, 7, 32, 48, 1, true]} />
    <shaderMaterial vertexShader={shaftVertex} fragmentShader={shaftFragment} side={THREE.DoubleSide} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
  </mesh>;
}
export function Atmosphere({ inRoom, low, preset = 'golden' }: { inRoom: boolean; low: boolean; preset?: TimeOfDay }) {
  const settings=ATMOSPHERE_PRESETS[preset];
  const uniforms=useMemo(()=>({zenith:{value:new THREE.Color(settings.zenith)},horizon:{value:new THREE.Color(settings.horizon)},night:{value:settings.night?1:0}}),[settings]);
  return <>
    {!inRoom && <>
      <mesh renderOrder={-100} raycast={() => {}}><sphereGeometry args={[180, 48, 32]} /><shaderMaterial uniforms={uniforms} vertexShader={skyVertex} fragmentShader={skyFragment} side={THREE.BackSide} depthWrite={false} /></mesh>
      <fog attach="fog" args={[settings.horizon, 65, 180]} />
    </>}
    {!inRoom && settings.night && <Stars radius={120} depth={35} count={low?350:1500} factor={3} fade speed={0.15}/> }
    <hemisphereLight args={['#bfe0ff', '#a08a6c', inRoom ? 0.55 : settings.ambient]} />
    <directionalLight position={[10, 8, -10]} intensity={settings.night?0.15:0.5} color="#b7d5ee" />
    <directionalLight position={inRoom ? [1.8, 5, -3.8] : [-12, 16, 8]} intensity={inRoom ? (settings.night?0.7:2) : settings.intensity} color={settings.sun} castShadow={!low}
      shadow-mapSize={[4096, 4096]} shadow-camera-left={-25} shadow-camera-right={25} shadow-camera-top={25} shadow-camera-bottom={-25} shadow-camera-far={80} shadow-normalBias={0.025} shadow-bias={-0.0001} />
    {!low && <>
      <SoftShadows size={18} samples={20} focus={0.4} />
      <ModelFallback fallback={null}><Environment files={WORLD_HDR} environmentIntensity={settings.night?0.08:inRoom ? 0.18 : 0.28} /></ModelFallback>
      {!settings.night && <LightShaft room={inRoom} />}
    </>}
  </>;
}
