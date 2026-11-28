import { TextSprite } from '../labels/TextSprite';
import { useEffect, useMemo, useRef } from 'react';

import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ExpandedPart, SceneObject } from '@memory-palace/shared';
import { sampleKeyframes } from '../behaviors/keyframes';

const geometries=new Map<string,THREE.BufferGeometry>();
function geometry(p:ExpandedPart,low:boolean):THREE.BufferGeometry {
  const ratio=Math.min(0.45,p.size.y/p.size.x),key=`${p.shape}:${low}:${p.shape==='torus'||p.shape==='ring'?ratio.toFixed(3):''}`;
  let g=geometries.get(key);if(g)return g;
  const n=low?12:32;
  switch(p.shape){
    case 'box':g=low?new THREE.BoxGeometry(1,1,1):new RoundedBoxGeometry(1,1,1,3,0.07);break;
    case 'sphere':g=new THREE.SphereGeometry(0.5,n,low?8:24);break;
    case 'cylinder':g=new THREE.CylinderGeometry(0.5,0.5,1,n);break;
    case 'cone':g=new THREE.ConeGeometry(0.5,1,n);break;
    case 'capsule':g=new THREE.CapsuleGeometry(0.25,0.5,low?3:8,n);g.scale(2,1,2);break;
    case 'torus':g=new THREE.TorusGeometry((1-ratio)/2,ratio/2,low?6:12,n*2);break;
    case 'ring':g=new THREE.RingGeometry(Math.max(0.01,0.5-ratio),0.5,n*2);break;
    default:g=new THREE.PlaneGeometry(1,1);
  }
  geometries.set(key,g);return g;
}
function material(p:ExpandedPart):THREE.Material {
  const color=p.highlighted?p.highlightColor??'#ffe066':p.color??'#5ed6d0';
  const opacity=p.opacity??(p.material==='glass'?0.35:1);
  const common={color,opacity,transparent:opacity<1,side:THREE.DoubleSide};
  if(p.material==='toon')return new THREE.MeshToonMaterial(common);
  return new THREE.MeshPhysicalMaterial({...common,roughness:p.material==='matte'?0.85:p.material==='metal'?0.24:0.28,metalness:p.material==='metal'?0.85:0.05,clearcoat:p.material==='glossy'?0.7:0,transmission:0,depthWrite:opacity>=1,emissive:p.highlighted?color:p.material==='glow'?color:'#000000',emissiveIntensity:p.highlighted?0.45:p.material==='glow'?0.8:0});
}
function dimensions(p:ExpandedPart):[number,number,number]{if(p.shape==='sphere')return [p.size.x,p.size.x,p.size.x];if(p.shape==='torus'||p.shape==='ring')return [p.size.x,p.size.x,p.size.x];if(p.shape==='tube')return [1,1,1];return [p.size.x,p.size.y,p.size.z];}
function pose(p:ExpandedPart,t:number){const k=p.track?sampleKeyframes(p.track,t,{position:p.position,rotationDeg:p.rotationDeg??{x:0,y:0,z:0},scale:1,color:p.color??'#5ed6d0',opacity:p.opacity??1}):{position:p.position,rotationDeg:p.rotationDeg,scale:1,color:p.color,opacity:p.opacity};const active=p.animationLoop||t<1.6;const offset=active&&p.animation==='bounce'?Math.abs(Math.sin(t*7))*0.18:p.animation==='float'?Math.sin(t*2)*0.15:0;return {...k,position:{...k.position!,y:k.position!.y+offset},rotationDeg:{x:k.rotationDeg?.x??0,y:(k.rotationDeg?.y??0)+(active&&p.animation==='spin'?t*160:0),z:k.rotationDeg?.z??0},scale:(k.scale??1)*(active&&p.animation==='pulse'?1+Math.sin(t*8)*0.12:1)};}
function PartView({part:p,low}:{part:ExpandedPart;low:boolean}){
  const group=useRef<THREE.Group>(null),spark=useRef<THREE.Mesh>(null),elapsed=useRef(0);
  const mat=useMemo(()=>material(p),[p.material,p.color,p.opacity,p.highlighted,p.highlightColor]);
  const geom=useMemo(()=>p.shape==='tube'?new THREE.TubeGeometry(new THREE.CatmullRomCurve3((p.points??[]).map(v=>new THREE.Vector3(v.x,v.y,v.z)),false,'centripetal'),low?32:Math.min(256,(p.points?.length??2)*8),p.radius??0.035,low?5:10,false):geometry(p,low),[p.shape,p.points,p.radius,p.size.x,p.size.y,low]);
  useEffect(()=>()=>{mat.dispose();},[mat]);useEffect(()=>()=>{if(p.shape==='tube')geom.dispose();},[geom,p.shape]);
  useEffect(()=>{elapsed.current=0;},[p.nonce,p.track]);
  useFrame((_,dt)=>{elapsed.current+=dt;const g=group.current;if(!g)return;const t=elapsed.current-(p.revealMs??0)/1000;g.visible=t>=0;const k=pose(p,elapsed.current),r=k.rotationDeg;
    g.position.set(k.position.x,k.position.y,k.position.z);g.rotation.set(r.x*Math.PI/180,r.y*Math.PI/180,r.z*Math.PI/180,'XYZ');const pop=p.revealMs===0?1:Math.min(1,Math.max(0,t)*6);g.scale.setScalar(k.scale*(1-Math.pow(1-pop,3)));
    if('color'in mat&&k.color)(mat as THREE.MeshStandardMaterial).color.set(k.color);if(k.opacity!==undefined){mat.opacity=k.opacity;mat.transparent=k.opacity<1;}
    if(spark.current){spark.current.visible=t>=0&&t<0.45&&(p.revealMs??0)>0;spark.current.scale.setScalar(0.06+Math.max(0,t)*0.25);(spark.current.material as THREE.MeshBasicMaterial).opacity=Math.max(0,1-t/0.45);}
  });
  return <group name={`part:${p.id}`} ref={group}>
    {p.shape==='text'?<TextSprite text={p.text ?? ''} height={Math.max(0.08,p.size.y)} color={p.color??'#2b2d42'} overlay={false}/>:<mesh dispose={null} geometry={geom} material={mat} scale={dimensions(p)} castShadow={!low} receiveShadow />}
    {!low&&<mesh ref={spark} visible={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#c9fff3" transparent toneMapped={false}/></mesh>}
  </group>;
}
function Instances({parts,low}:{parts:ExpandedPart[];low:boolean}){
  const ref=useRef<THREE.InstancedMesh>(null),spark=useRef<THREE.Mesh>(null),elapsed=useRef(0),births=useRef(new Map<string,number>());
  const scratch=useMemo(()=>new THREE.Object3D(),[]),color=useMemo(()=>new THREE.Color(),[]);
  const mat=useMemo(()=>material({...parts[0]!,color:'#ffffff'}),[parts[0]!.material,parts[0]!.opacity]);
  useEffect(()=>()=>mat.dispose(),[mat]);
  useFrame((_,dt)=>{elapsed.current+=dt;const mesh=ref.current;if(!mesh)return;if(spark.current)spark.current.visible=false;parts.forEach((p,i)=>{if(!births.current.has(p.id))births.current.set(p.id,elapsed.current);const t=elapsed.current-births.current.get(p.id)!-(p.revealMs??0)/1000;const pop=p.revealMs===0?1:Math.min(1,Math.max(0,t)*6);const dims=dimensions(p);scratch.position.set(p.position.x,p.position.y,p.position.z);scratch.rotation.set((p.rotationDeg?.x??0)*Math.PI/180,(p.rotationDeg?.y??0)*Math.PI/180,(p.rotationDeg?.z??0)*Math.PI/180);scratch.scale.set(dims[0]*pop,dims[1]*pop,dims[2]*pop);scratch.updateMatrix();mesh.setMatrixAt(i,scratch.matrix);mesh.setColorAt(i,color.set(p.color??'#5ed6d0'));if(spark.current&&t>=0&&t<0.4&&(p.revealMs??0)>0){spark.current.visible=true;spark.current.position.set(p.position.x,p.position.y,p.position.z);spark.current.scale.setScalar(0.06+t*0.1);(spark.current.material as THREE.MeshBasicMaterial).opacity=1-t/0.4;}});mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;});
  return <group><instancedMesh dispose={null} key={parts.length} ref={ref} args={[geometry(parts[0]!,low),mat,parts.length]} frustumCulled={false} castShadow={!low} receiveShadow/>{!low&&<mesh ref={spark} visible={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#d6fff5" transparent toneMapped={false}/></mesh>}</group>;
}
/** Shape/material batches share unit geometry; animated/highlighted parts remain individually addressable. */
export function BuiltModelView({object,low=false}:{object:SceneObject;low?:boolean}){
  const parts=object.model?.parts??[];
  const batches=new Map<string,ExpandedPart[]>(),single:ExpandedPart[]=[];
  for(const raw of parts){const p={...raw,...(object.highlighted?{highlighted:true,highlightColor:object.highlightColor}:{}),...(object.color?{color:object.color}:{})};if(parts.length<24||p.shape==='tube'||p.shape==='text'||p.track||p.animation||p.highlighted){single.push(p);continue;}const key=`${p.shape}:${p.material}:${p.opacity}:${p.shape==='torus'||p.shape==='ring'?p.size.y/p.size.x:''}`;const list=batches.get(key)??[];list.push(p);batches.set(key,list);}
  return <group>{single.map(p=><PartView key={p.id} part={p} low={low}/>)}{[...batches].map(([key,parts])=><Instances key={key} parts={parts} low={low}/>)}</group>;
}
