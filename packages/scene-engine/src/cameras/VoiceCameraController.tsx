import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraRequest, Location, SceneSnapshot, WorldState } from '@memory-palace/shared';
import { cameraGoalFor, type CameraGoal } from './camera-goals';
import { sampleFlight, flightLift, reducedMotion } from './camera-director';
import { objectBounds } from '../primitives/placement';
import { centerOf } from '../relations/geometry';
import { partWorldPosition } from '../commands/creative-reducer';

export function VoiceCameraController({request,world,location,snapshot,ready}:{ready:boolean;request:CameraRequest|undefined;world:WorldState;location:Location;snapshot:SceneSnapshot}){
  const camera=useThree(s=>s.camera),controls=useThree(s=>s.controls) as unknown as {target:THREE.Vector3;update():void}|null,gl=useThree(s=>s.gl),aspect=useThree(s=>s.size.width/Math.max(1,s.size.height));
  const state=useRef<{goals:CameraGoal[];from:THREE.Vector3;target:THREE.Vector3;elapsed:number;duration:number}|null>(null),handled=useRef('');
  useEffect(()=>{
    if(!ready||!request||!controls||handled.current===request.id)return;
    // Wait for the app's room/world transition to settle before a cross-view shot.
    if(request.action==='tour'&&location.view==='room')return;
    handled.current=request.id;
    let base=cameraGoalFor(location,world,snapshot.cameraTarget,aspect),focus=controls.target.clone();
    const palace=world.palaces.find(p=>p.id===request.target||p.name.toLowerCase()===request.target?.toLowerCase());
    if(palace&&location.view!=='room'){base=cameraGoalFor({view:'palace',palaceId:palace.id},world,undefined,aspect);focus=base.target.clone();}
    if(request.target&&location.view==='room'){
      const exact=snapshot.objects.find(o=>o.id===request.target||o.label?.toLowerCase()===request.target?.toLowerCase());
      const [id,partId]=request.target.split('/'),object=exact??snapshot.objects.find(o=>o.id===id),part=exact?undefined:object?.model?.parts.find(p=>p.id===partId);
      if(object){const p=part?partWorldPosition(object,part):centerOf(objectBounds(object));focus.set(p.x,p.y,p.z);}
    }
    const offset=camera.position.clone().sub(controls.target),goal={position:camera.position.clone(),target:focus,fov:45};
    switch(request.action){
      case 'orbit-left':case 'orbit-right':offset.applyAxisAngle(new THREE.Vector3(0,1,0),request.action==='orbit-left'?-Math.PI/4:Math.PI/4);goal.position.copy(focus).add(offset);break;
      case 'zoom-in':case 'zoom-out':offset.multiplyScalar(request.action==='zoom-in'?0.72:1.4);offset.clampLength(location.view==='room'?2:4,location.view==='room'?18:95);goal.position.copy(focus).add(offset);break;
      case 'top-down':goal.position.copy(focus).add(new THREE.Vector3(0,Math.max(6,offset.length()),0.08));break;
      case 'close-up':goal.position.copy(focus).add(offset.normalize().multiplyScalar(location.view==='room'?3.5:8));break;
      case 'wide':goal.position.copy(focus).add(offset.normalize().multiplyScalar(location.view==='room'?12:45));break;
      case 'reset':goal.position.copy(base.position);goal.target.copy(base.target);break;
      case 'look-at':goal.position.copy(palace&&location.view!=='room'?base.position:focus.clone().add(offset.normalize().multiplyScalar(location.view==='room'?5:12)));break;
      case 'tour':break;
    }
    const goals=request.action==='tour'?world.palaces.map(p=>cameraGoalFor({view:'palace',palaceId:p.id},world,undefined,aspect)).concat(cameraGoalFor({view:'world'},world,undefined,aspect)):[goal];
    state.current={goals,from:camera.position.clone(),target:controls.target.clone(),elapsed:0,duration:reducedMotion()?0.01:(request.durationMs??(request.action==='tour'?2200:1000))/1000};
  },[request,controls,camera,world,location,snapshot,aspect,ready]);
  useEffect(()=>{const stop=()=>{state.current=null;};gl.domElement.addEventListener('pointerdown',stop);gl.domElement.addEventListener('wheel',stop);return()=>{gl.domElement.removeEventListener('pointerdown',stop);gl.domElement.removeEventListener('wheel',stop);};},[gl]);
  useFrame((_,dt)=>{const s=state.current,g=s?.goals[0];if(!s||!g||!controls)return;s.elapsed+=dt;const t=Math.min(1,s.elapsed/s.duration);sampleFlight(s.from,g.position,t,location.view==='room'?0:flightLift(s.from,g.position),camera.position);sampleFlight(s.target,g.target,t,0,controls.target);camera.lookAt(controls.target);if(camera instanceof THREE.PerspectiveCamera){camera.fov=g.fov??45;camera.updateProjectionMatrix();}controls.update();if(t===1){s.goals.shift();s.from.copy(camera.position);s.target.copy(controls.target);s.elapsed=0;if(!s.goals.length)state.current=null;}});
  return null;
}
