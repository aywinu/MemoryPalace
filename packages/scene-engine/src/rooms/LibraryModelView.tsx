import { TextSprite } from '../labels/TextSprite';
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { SceneObject } from '@memory-palace/shared';
import { resolveAnimation } from '../library/model-library';
import { smoothGeometry } from '../models/smooth-geometry';
export function Shimmer({height=1}:{height?:number}){const ref=useRef<THREE.Mesh>(null);useFrame(({clock})=>{if(ref.current){const m=ref.current.material as THREE.MeshStandardMaterial;m.emissiveIntensity=0.15+Math.sin(clock.elapsedTime*4)*0.12;}});return <mesh ref={ref} position={[0,height/2,0]} scale={[0.5,height,0.5]}><capsuleGeometry args={[0.4,0.3,4,12]}/><meshStandardMaterial color="#83d9d5" transparent opacity={0.35} emissive="#b7fff2"/></mesh>;}
class ModelBoundary extends Component<{children:ReactNode;name:string},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return {failed:true};}override render(){return this.state.failed?<group><Shimmer/><TextSprite text={`Model unavailable: ${this.props.name}`} position={[0,1,0]} height={0.2}/></group>:this.props.children;}}
function Loaded({object,clip,low}:{object:SceneObject;clip:RefObject<string>;low:boolean}){
  const library=object.library!,gltf=useGLTF(library.path),root=useRef<THREE.Group>(null);
  const instance=useMemo(()=>{const c=clone(gltf.scene);c.traverse(n=>{if(n instanceof THREE.Mesh){n.geometry=smoothGeometry(n.geometry);n.castShadow=!low;n.receiveShadow=true;if(n instanceof THREE.SkinnedMesh)n.frustumCulled=false;const upgrade=(m:THREE.Material)=>{const next=m.clone();if(next instanceof THREE.MeshStandardMaterial){next.flatShading=false;next.roughness=0.62;next.metalness=0.04;if(next.map)next.map.colorSpace=THREE.SRGBColorSpace;}return next;};n.material=Array.isArray(n.material)?n.material.map(upgrade):upgrade(n.material);}});return c;},[gltf.scene,low]);
  const fit=useMemo(()=>{instance.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(instance,true);const center=b.getCenter(new THREE.Vector3());return {scale:library.height/Math.max(0.0001,b.max.y-b.min.y),offset:[-center.x,-b.min.y,-center.z] as [number,number,number]};},[instance,library.height]);
  const {actions}=useAnimations(gltf.animations,root);const current=useRef<string|undefined>(undefined);
  useFrame(()=>{const name=resolveAnimation(library.animations,object.library?.clip??clip.current)??resolveAnimation(library.animations,'idle');if(name!==current.current){if(current.current)actions[current.current]?.fadeOut(0.3);if(name)actions[name]?.reset().fadeIn(0.3).play();current.current=name;}});
  useEffect(()=>()=>{instance.traverse(n=>{if(n instanceof THREE.Mesh){for(const m of Array.isArray(n.material)?n.material:[n.material])m.dispose();}});},[instance]);
  return <group ref={root} scale={fit.scale}><primitive object={instance} position={fit.offset} dispose={null}/></group>;
}
export function LibraryModelView({object,clip,low=false}:{object:SceneObject;clip:RefObject<string>;low?:boolean}){return <ModelBoundary name={object.library!.key}><Suspense fallback={<Shimmer height={object.library!.height}/>}><Loaded object={object} clip={clip} low={low}/></Suspense></ModelBoundary>;}
