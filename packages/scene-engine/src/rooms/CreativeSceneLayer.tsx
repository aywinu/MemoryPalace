import { TextSprite } from '../labels/TextSprite';
import { useEffect, useRef } from 'react';

import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SceneObject, SceneSnapshot } from '@memory-palace/shared';
import { BuiltModelView } from './BuiltModelView';
import { LibraryModelView } from './LibraryModelView';
import { PlotView } from './PlotView';
import { PhysicsBody, PhysicsLayer } from './PhysicsLayer';
import { AssetMesh } from '../primitives/AssetMesh';
import { sampleBehavior, behaviorYaw } from '../behaviors/kinematics';
import { sampleKeyframes } from '../behaviors/keyframes';
import { localBounds } from '../primitives/placement';
import { isCreativeObject } from './creative-object';
import { ObjectBoundary } from './ObjectBoundary';
function CreativeObject({object:o,scene,low}:{object:SceneObject;scene:SceneSnapshot;low:boolean}){
  const group=useRef<THREE.Group>(null),visual=useRef<THREE.Group>(null),time=useRef(0),clip=useRef('idle');
  const clones=useRef(new Map<THREE.Material,THREE.Material>());
  const original=useRef(new WeakMap<THREE.Material,{color?:THREE.Color;emissive?:THREE.Color;opacity:number}>());
  useEffect(()=>()=>{for(const m of clones.current.values())m.dispose();},[]);
  useEffect(()=>{time.current=0;},[o.animationNonce,o.behavior,o.track]);
  useFrame((_,dt)=>{time.current+=dt;const g=group.current,v=visual.current;if(!g||!v)return;let position=o.position,rotation=o.rotationDeg??{x:0,y:o.rotationY*180/Math.PI,z:0},scale=o.scale;
    if(o.behavior){const target=o.behavior.targetId?scene.objects.find(e=>e.id===o.behavior!.targetId):undefined;const b=target?{...o.behavior,area:{center:target.position,radius:o.behavior.radius??1.4}}:o.behavior;const sample=sampleBehavior(b,time.current,o.id,o.position,scene.objects.filter(e=>e.groupId&&e.groupId===o.groupId&&e.id!==o.id).map(e=>sampleBehavior(e.behavior??b,time.current,e.id,e.position).position));position=sample.position;rotation={...rotation,y:behaviorYaw(b.kind,o.rotationY,sample.yaw)*180/Math.PI};clip.current=sample.clip;}
    const k=o.track?sampleKeyframes(o.track,time.current,{position,rotationDeg:rotation,scale,...(o.track?.keyframes.some(f=>f.color!==undefined)?{color:o.color??'#ffffff'}:{}),...(o.track?.keyframes.some(f=>f.opacity!==undefined)?{opacity:1}:{})}):undefined;
    position=k?.position??position;rotation=k?.rotationDeg??rotation;scale=k?.scale??scale;
    if(!o.physics){g.position.lerp(new THREE.Vector3(position.x,position.y,position.z),1-Math.exp(-6*dt));const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rotation.x*Math.PI/180,rotation.y*Math.PI/180,rotation.z*Math.PI/180,'XYZ'));g.quaternion.slerp(q,1-Math.exp(-8*dt));}
    const active=o.animationLoop||time.current<1.6;let y=0;
    if(o.animation==='bounce'&&active)y=Math.abs(Math.sin(time.current*7))*0.25;
    if(o.animation==='float')y=0.2+Math.sin(time.current*2)*0.15;
    if(o.animation==='fall'&&!o.physics)y=scene.environment.gravity?Math.max(-o.position.y,-4.905*time.current*time.current):Math.sin(time.current*2)*0.1;
    v.position.y=y;v.scale.setScalar(scale*(o.animation==='pulse'&&active?1+Math.sin(time.current*8)*0.12:1));v.rotation.y=o.animation==='spin'&&active?time.current*3:0;v.position.x=o.animation==='shake'&&active?Math.sin(time.current*40)*0.05:0;
    if(k?.color||k?.opacity!==undefined||o.library)v.traverse(n=>{
      if(!(n instanceof THREE.Mesh))return;
      // Catalogue materials are shared by Round 3; animated variants must be instance-owned.
      if(!o.model&&!o.library&&!o.plot){const own=(source:THREE.Material)=>{if([...clones.current.values()].includes(source))return source;let copy=clones.current.get(source);if(!copy){copy=source.clone();clones.current.set(source,copy);}return copy;};n.material=Array.isArray(n.material)?n.material.map(own):own(n.material);}
      for(const mat of Array.isArray(n.material)?n.material:[n.material]){
        if(!original.current.has(mat))original.current.set(mat,{...('color'in mat?{color:(mat as THREE.MeshStandardMaterial).color.clone()}:{}),...('emissive'in mat?{emissive:(mat as THREE.MeshStandardMaterial).emissive.clone()}:{}),opacity:mat.opacity});
        const base=original.current.get(mat)!;
        if('color'in mat && (k?.color||base.color))(mat as THREE.MeshStandardMaterial).color.set(k?.color??base.color!);
        if(k?.opacity!==undefined){mat.opacity=k.opacity;mat.transparent=k.opacity<1;}
        if(o.library&&'emissive'in mat)(mat as THREE.MeshStandardMaterial).emissive.set(o.highlighted?o.highlightColor??'#ffe066':base.emissive??'#000000');
      }
    });
  });
  const b=localBounds(o);
  const content=<group ref={group} position={o.physics?[0,0,0]:[o.position.x,o.position.y,o.position.z]} rotation={o.physics?[0,0,0]:[(o.rotationDeg?.x??0)*Math.PI/180,o.rotationY,(o.rotationDeg?.z??0)*Math.PI/180]}>
    <group name={`object:${o.id}`} ref={visual} scale={o.scale}>{o.model?<BuiltModelView object={o} low={low}/>:o.library?<LibraryModelView object={o} clip={clip} low={low}/>:o.plot?<PlotView plot={o.plot} low={low}/>:<AssetMesh assetId={o.assetId} color={o.color} highlighted={o.highlighted} highlightColor={o.highlightColor} low={low}/>}</group>
    {o.label&&<TextSprite text={o.label} position={[0,b.max.y*o.scale+0.3,0]} height={0.22}/>}
  </group>;
  return o.physics?<PhysicsBody object={o}>{content}</PhysicsBody>:content;
}
export function CreativeSceneLayer({scene,low}:{scene:SceneSnapshot;low:boolean}){
  const content=scene.objects.filter(isCreativeObject).map(o=><ObjectBoundary key={o.id} name={o.id} position={[o.position.x,o.position.y,o.position.z]}><CreativeObject object={o} scene={scene} low={low}/></ObjectBoundary>);
  return scene.objects.some(o=>o.physics)?<PhysicsLayer scene={scene}>{content}</PhysicsLayer>:<>{content}</>;
}
