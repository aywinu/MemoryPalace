import * as THREE from 'three';
import type { Endpoint, SceneLink, SceneSnapshot } from '@memory-palace/shared';
import { localBounds, objectBounds, partBounds, corners, union, rotate } from '../primitives/placement';
import { centerOf, linkPoint, surfaceAnchor } from './geometry';
export function endpointBounds(e:Endpoint,snapshot:SceneSnapshot,root:THREE.Scene){
  if('position'in e)return {min:e.position,max:e.position};
  const exact=snapshot.objects.find(o=>o.id===e.targetId),[id,partId]=e.targetId.split('/');
  const object=exact??snapshot.objects.find(o=>o.id===id);if(!object)return undefined;
  const part=exact?undefined:object.model?.parts.find(p=>p.id===partId);
  const live=root.getObjectByName(`object:${object.id}`);
  if(live){
    live.updateWorldMatrix(true,false);
    const partLive=part?live.getObjectByName(`part:${part.id}`):undefined;
    if(partLive){partLive.updateWorldMatrix(true,true);const b=new THREE.Box3().setFromObject(partLive);if(!b.isEmpty())return {min:{x:b.min.x,y:b.min.y,z:b.min.z},max:{x:b.max.x,y:b.max.y,z:b.max.z}};}
    const bounds=part?partBounds(part):localBounds(object);
    return union(corners(bounds).map(v=>{const p=new THREE.Vector3(v.x,v.y,v.z).applyMatrix4(live.matrixWorld);return {x:p.x,y:p.y,z:p.z};}));
  }
  if(part)return union(corners(partBounds(part)).map(v=>{const p=rotate({x:v.x*object.scale,y:v.y*object.scale,z:v.z*object.scale},object.rotationDeg??{x:0,y:object.rotationY*180/Math.PI,z:0});return {x:p.x+object.position.x,y:p.y+object.position.y,z:p.z+object.position.z};}));
  return objectBounds(object);
}
export function curveFor(link:SceneLink,snapshot:SceneSnapshot,root:THREE.Scene){
  const a=endpointBounds(link.from,snapshot,root),b=endpointBounds(link.to,snapshot,root);if(!a||!b)return undefined;
  const from='targetId'in link.from?surfaceAnchor(a,centerOf(b)):centerOf(a),to='targetId'in link.to?surfaceAnchor(b,centerOf(a)):centerOf(b);
  return (t:number)=>linkPoint(from,to,t,link.curved??0,link.style==='cable'?link.sag??0.15:0);
}
