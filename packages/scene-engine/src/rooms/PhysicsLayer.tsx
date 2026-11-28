import { constraintData } from '../behaviors/physics';
import { createContext, Suspense, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Physics, RigidBody, CuboidCollider, BallCollider, useRapier, type RapierRigidBody } from '@react-three/rapier';
import { useFrame } from '@react-three/fiber';
import { Trail } from '@react-three/drei';
import * as THREE from 'three';
import type { SceneObject, SceneSnapshot } from '@memory-palace/shared';
import { localBounds } from '../primitives/placement';
import { sampleBehavior, behaviorYaw } from '../behaviors/kinematics';
import { sampleKeyframes } from '../behaviors/keyframes';
const Bodies=createContext(new Map<string,RapierRigidBody>());
export function PhysicsBody({object,children}:{object:SceneObject;children:ReactNode}) {
  const bodies=useContext(Bodies),body=useRef<RapierRigidBody>(null),arrow=useRef<THREE.ArrowHelper>(null),time=useRef(0);
  const b=localBounds(object),s=object.scale;
  const size:[number,number,number]=[(b.max.x-b.min.x)*s/2,(b.max.y-b.min.y)*s/2,(b.max.z-b.min.z)*s/2];
  const center:[number,number,number]=[(b.max.x+b.min.x)*s/2,(b.max.y+b.min.y)*s/2,(b.max.z+b.min.z)*s/2];
  const physics=object.physics!;
  const rotations=object.rotationDeg??{x:0,y:object.rotationY*180/Math.PI,z:0};
  const rotation:[number,number,number]=[rotations.x*Math.PI/180,rotations.y*Math.PI/180,rotations.z*Math.PI/180];
  useEffect(()=>{if(body.current)bodies.set(object.id,body.current);return()=>{bodies.delete(object.id);};},[object.id,bodies]);
  useEffect(()=>{const b=body.current;if(b){b.setTranslation(object.position,true);b.setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),true);}},[object.position.x,object.position.y,object.position.z,rotations.x,rotations.y,rotations.z]);
  useEffect(()=>{const b=body.current;if(b&&object.impulse){b.applyImpulse(object.impulse.value,true);if(object.impulse.torque)b.applyTorqueImpulse(object.impulse.torque,true);}},[object.impulse?.nonce]);
  useEffect(()=>{const b=body.current;if(b&&object.launch){b.setTranslation(object.position,true);b.setLinvel(object.launch.velocity,true);b.setAngvel({x:0,y:0,z:0},true);}},[object.launch?.nonce]);
  useFrame((_,dt)=>{time.current+=dt;const b=body.current;if(!b)return;
    if(physics.body==='kinematic'){
      let position=object.position,yaw=object.rotationY;
      if(object.behavior){const sample=sampleBehavior(object.behavior,time.current,object.id,object.position);position=sample.position;yaw=behaviorYaw(object.behavior.kind,object.rotationY,sample.yaw);}
      const frame=object.track?sampleKeyframes(object.track,time.current,{position,rotationDeg:{x:0,y:yaw*180/Math.PI,z:0}}):undefined;
      b.setNextKinematicTranslation(frame?.position??position);const r=frame?.rotationDeg;b.setNextKinematicRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler((r?.x??0)*Math.PI/180,r?r.y*Math.PI/180:yaw,(r?.z??0)*Math.PI/180)));
    }
    if(arrow.current){const v=b.linvel(),length=Math.hypot(v.x,v.y,v.z);arrow.current.visible=length>0.05;if(length>0.05){arrow.current.setDirection(new THREE.Vector3(v.x,v.y,v.z).normalize());arrow.current.setLength(Math.min(2,length*0.15),0.16,0.08);}}
  });
  return <RigidBody ref={body} type={physics.body==='kinematic'?'kinematicPosition':physics.body} position={[object.position.x,object.position.y,object.position.z]} rotation={rotation} colliders={physics.collider==='hull'?'hull':false} mass={physics.mass??1} ccd restitution={physics.restitution??0.45} friction={physics.friction??0.6}>
    {physics.collider!=='hull'&&(physics.collider==='ball'?<BallCollider args={[Math.max(...size)]} position={center} mass={physics.mass??1}/>:<CuboidCollider args={size.map(v=>Math.max(0.01,v)) as [number,number,number]} position={center} mass={physics.mass??1}/>)}
    {object.launch?.trail?<Trail width={0.14} length={12} color="#62e9dc" attenuation={t=>t*t}>{children}</Trail>:children}
    {object.launch?.velocityArrow&&<arrowHelper ref={arrow} args={[new THREE.Vector3(1,0,0),new THREE.Vector3(...center),1,'#ffd166']}/>}
  </RigidBody>;
}
function ConstraintVisual({constraint:c}:{constraint:NonNullable<SceneSnapshot['constraints']>[number]}){
  const bodies=useContext(Bodies),mesh=useRef<THREE.Mesh>(null);
  const geometry=useMemo(()=>new THREE.BufferGeometry().setFromPoints(Array.from({length:129},()=>new THREE.Vector3())),[]);
  const line=useMemo(()=>new THREE.Line(geometry,new THREE.LineBasicMaterial({color:'#ffd98a'})),[geometry]);
  useEffect(()=>()=>{geometry.dispose();line.material.dispose();},[geometry,line]);
  useFrame(()=>{const a=bodies.get(c.a),b=bodies.get(c.b);if(!a||!b)return;
    const anchor=(body:RapierRigidBody,p:{x:number;y:number;z:number}|undefined)=>{const r=body.rotation(),t=body.translation();return new THREE.Vector3(p?.x??0,p?.y??0,p?.z??0).applyQuaternion(new THREE.Quaternion(r.x,r.y,r.z,r.w)).add(new THREE.Vector3(t.x,t.y,t.z));};
    const start=anchor(a,c.anchorA),end=anchor(b,c.anchorB),delta=end.clone().sub(start),length=delta.length();
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize());
    if(mesh.current){mesh.current.position.copy(start).add(end).multiplyScalar(0.5);mesh.current.quaternion.copy(q);mesh.current.scale.set(1,Math.max(length,0.001),1);}
    if(c.kind==='spring'){const attr=geometry.getAttribute('position');for(let i=0;i<=128;i++){const t=i/128,v=new THREE.Vector3(Math.cos(t*Math.PI*24)*0.08, t*length,Math.sin(t*Math.PI*24)*0.08).applyQuaternion(q).add(start);attr.setXYZ(i,v.x,v.y,v.z);}attr.needsUpdate=true;geometry.computeBoundingSphere();}
  });
  return c.kind==='spring'?<primitive object={line}/>:<mesh ref={mesh}><cylinderGeometry args={[0.014,0.014,1,8]}/><meshStandardMaterial color="#e7d3a3" roughness={0.6}/></mesh>;
}

function Simulation({scene}:{scene:SceneSnapshot}){
  const {step,world,rapier}=useRapier(),bodies=useContext(Bodies),joints=useRef(new Map<string,number>());
  // Manually pass scaled elapsed time into Rapier's fixed 1/60 accumulator.
  useFrame((_,dt)=>{if(document.visibilityState==='hidden')return;
    const wanted=new Set((scene.constraints??[]).map(c=>JSON.stringify(c)));
    for(const [key,handle] of joints.current)if(!wanted.has(key)){const j=world.getImpulseJoint(handle);if(j)world.removeImpulseJoint(j,true);joints.current.delete(key);}
    for(const c of scene.constraints??[]){const key=JSON.stringify(c);if(joints.current.has(key))continue;const a=bodies.get(c.a),b=bodies.get(c.b);if(!a||!b)continue;const data=constraintData(rapier,c);const j=world.createImpulseJoint(data,a,b,true);joints.current.set(key,j.handle);}
    if(scene.environment.physics?.enabled??true)step(Math.min(dt,0.1)*(scene.environment.physics?.timeScale??1));
  },-0.5);
  return null;
}
/** LearningRoom unmounts outside a room. Hidden tabs stop stepping; bodies use a fixed 60 Hz solver. */
export function PhysicsLayer({scene,children}:{scene:SceneSnapshot;children:ReactNode}) {
  const bodies=useMemo(()=>new Map<string,RapierRigidBody>(),[]);
  const g=scene.environment.physics?.gravity??{x:0,y:scene.environment.gravity?-9.81:0,z:0};
  return <Suspense fallback={null}><Physics paused timeStep={1/60} gravity={[g.x,g.y,g.z]} numSolverIterations={8}><Bodies.Provider value={bodies}>
    <RigidBody type="fixed" colliders={false}><CuboidCollider args={[5.5,0.1,5]} position={[0,-0.1,0]}/><CuboidCollider args={[0.1,3,5]} position={[-5.5,3,0]}/><CuboidCollider args={[0.1,3,5]} position={[5.5,3,0]}/><CuboidCollider args={[5.5,3,0.1]} position={[0,3,-5]}/><CuboidCollider args={[5.5,3,0.1]} position={[0,3,5]}/></RigidBody>
    {children}{scene.constraints?.map((c,i)=><ConstraintVisual key={`${c.a}-${c.b}-${i}`} constraint={c}/>)}<Simulation scene={scene}/>
  </Bodies.Provider></Physics></Suspense>;
}
