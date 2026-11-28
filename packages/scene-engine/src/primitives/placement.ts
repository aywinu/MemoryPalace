import { SCENE_ASSET_DIMENSIONS } from '@memory-palace/shared';
import type { ExpandedPart, Placement, SceneObject, Vec3 } from '@memory-palace/shared';
import { getAsset } from '../registry/asset-registry';
export interface Bounds { min: Vec3; max: Vec3 }
export const origin = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** Intrinsic XYZ (R = Rx Ry Rz), matching Three Euler's XYZ order. */
export function rotate(v: Vec3, degrees: Vec3 = origin()): Vec3 {
  const [x,y,z] = [degrees.x,degrees.y,degrees.z].map(v => v*Math.PI/180);
  const cz=Math.cos(z!),sz=Math.sin(z!),cy=Math.cos(y!),sy=Math.sin(y!),cx=Math.cos(x!),sx=Math.sin(x!);
  const a=v.x*cz-v.y*sz,b=v.x*sz+v.y*cz,c=-a*sy+v.z*cy;
  return { x:a*cy+v.z*sy,y:b*cx-c*sx,z:b*sx+c*cx };
}
export function union(points: Vec3[]): Bounds {
  if (!points.length) return { min: origin(), max: origin() };
  return { min: { x: Math.min(...points.map(v=>v.x)), y: Math.min(...points.map(v=>v.y)), z: Math.min(...points.map(v=>v.z)) }, max: { x: Math.max(...points.map(v=>v.x)), y: Math.max(...points.map(v=>v.y)), z: Math.max(...points.map(v=>v.z)) } };
}
export function corners(b: Bounds): Vec3[] { return [b.min.x,b.max.x].flatMap(x=>[b.min.y,b.max.y].flatMap(y=>[b.min.z,b.max.z].map(z=>({x,y,z})))); }
export function partBounds(p: ExpandedPart): Bounds {
  let size = p.size;
  if (p.shape === 'sphere') size = { x: size.x, y: size.x, z: size.x };
  if (p.shape === 'torus' || p.shape === 'ring') size = { x: size.x, y: size.x, z: size.y };
  const local = p.shape === 'tube' && p.points ? union(p.points.flatMap(v => [-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>({ x: v.x+x*(p.radius??0.035), y:v.y+y*(p.radius??0.035), z:v.z+z*(p.radius??0.035) })))))) : { min: { x:-size.x/2,y:-size.y/2,z:-size.z/2 },max:{x:size.x/2,y:size.y/2,z:size.z/2} };
  return union(corners(local).map(v=> {const r=rotate(v,p.rotationDeg);return {x:r.x+p.position.x,y:r.y+p.position.y,z:r.z+p.position.z};}));
}
/** Catalogue footprint defaults to height; wide bases/containers use their measured procedural footprint. */
export function localBounds(o: SceneObject): Bounds {
  if(o.model) return union(o.model.parts.flatMap(p=>corners(partBounds(p))));
  if(o.library) { const s=o.library.rawSize; const h=o.library.height; return {min:{x:-s[0]/s[1]*h/2,y:0,z:-s[2]/s[1]*h/2},max:{x:s[0]/s[1]*h/2,y:h,z:s[2]/s[1]*h/2}}; }
  if(o.plot) { const w=o.plot.size?.width??3.5,h=o.plot.size?.height??2.5;return {min:{x:-w/2,y:0,z:-0.08},max:{x:w/2,y:h+0.08,z:0.08}}; }
  const h=getAsset(o.assetId).height,w=SCENE_ASSET_DIMENSIONS[o.assetId].x,d=SCENE_ASSET_DIMENSIONS[o.assetId].z; return {min:{x:-w/2,y:0,z:-d/2},max:{x:w/2,y:h,z:d/2}};
}
export function objectBounds(o: SceneObject): Bounds {
  return union(corners(localBounds(o)).map(p=> {const r=rotate({x:p.x*o.scale,y:p.y*o.scale,z:p.z*o.scale},o.rotationDeg??{x:0,y:o.rotationY*180/Math.PI,z:0}); return {x:r.x+o.position.x,y:r.y+o.position.y,z:r.z+o.position.z};}));
}
export function withBounds(o: SceneObject): SceneObject {
  const bounds=objectBounds(o);
  if (![...Object.values(bounds.min),...Object.values(bounds.max)].every(Number.isFinite)) throw new Error('object bounds exceed finite coordinates');
  return {...o,bounds};
}
/**
 * Fixed furniture/characters of the learning room (CozyStudy + PalaceGuide) that
 * generated content must never overlap. Keep in sync with rooms/CozyStudy.tsx,
 * rooms/StudyDetails.tsx and characters/PalaceGuide.tsx (guide at x 3.65, z 0.35).
 */
export const ROOM_OBSTACLES: Bounds[] = [
  { min: { x: 3.1, y: 0, z: -0.25 }, max: { x: 4.3, y: 2.1, z: 0.95 } },   // Palace Guide (+ gesture room)
  { min: { x: 0.4, y: 0, z: -4.4 }, max: { x: 3.2, y: 1.4, z: -2.5 } },   // desk + chair under the window
  { min: { x: 3.5, y: 0, z: -2.8 }, max: { x: 4.3, y: 1.4, z: -2.0 } },   // globe
  { min: { x: -5.5, y: 0, z: -3.6 }, max: { x: -4.8, y: 3.2, z: 0.4 } },  // left bookcases
  { min: { x: -4.6, y: 0, z: -5.0 }, max: { x: -2.6, y: 3.2, z: -4.4 } }, // back-left bookcase
  { min: { x: -5.5, y: 0, z: 1.3 }, max: { x: -4.6, y: 2.4, z: 3.5 } },   // fireplace
];

export function facingYaw(facing?: string): number { return facing === 'left' ? -90 : facing === 'right' ? 90 : facing === 'away' ? 180 : 0; }
export function resolvePlacement(o: SceneObject, existing: SceneObject[], options: { position?: Vec3; placement?: Placement; float?: boolean }): { position: Vec3; warnings: string[]; scale: number } {
  let b=objectBounds({...o,position:origin()});
  const p=options.placement;
  const fit=Math.min(1,8/Math.max(0.001,b.max.x-b.min.x),6/Math.max(0.001,b.max.z-b.min.z));
  const scale=o.scale*fit;
  if(fit<1)b=objectBounds({...o,scale,position:origin()});
  let position={...(options.position??origin())};
  const slots: Record<string,[number,number]>={center:[0,0],left:[-2.3,0],right:[2.3,0],front:[0,1.8],back:[0,-1.8],'front-left':[-2.3,1.8],'front-right':[2.3,1.8],'back-left':[-2.3,-1.8],'back-right':[2.3,-1.8],stage:[0,-2]};
  if(p) {
    const base=slots[p.slot??'center']!;
    let anchor={x:base[0],y:0,z:base[1]};
    if(p.relativeTo) {
      const target=existing.find(e=>e.id===p.relativeTo); if(!target) throw new Error(`missing placement.relativeTo ${p.relativeTo}`);
      const t=objectBounds(target),gap=p.gap??0.2;
      anchor={x:(t.min.x+t.max.x)/2,y:0,z:(t.min.z+t.max.z)/2};
      switch(p.side??'right') {
        case 'left':anchor.x=t.min.x-gap-b.max.x;break;
        case 'right':anchor.x=t.max.x+gap-b.min.x;break;
        case 'front':anchor.z=t.max.z+gap-b.min.z;break;
        case 'behind':anchor.z=t.min.z-gap-b.max.z;break;
        case 'above':anchor.y=t.max.y+gap-b.min.y;break;
        case 'on':anchor.y=t.max.y-b.min.y;break;
        case 'below':anchor.y=t.min.y-gap-b.max.y;break;
      }
    }
    position={x:anchor.x+(options.position?.x??0),y:anchor.y+(options.position?.y??0),z:anchor.z+(options.position?.z??0)};
  }
  if(!options.float && options.position?.y === undefined && !['above','on','below'].includes(p?.side??'')) position.y=-b.min.y || 0;
  const warnings:string[]=[];
  const clamp=()=>{ position.x=Math.max(-4-b.min.x,Math.min(4-b.max.x,position.x));position.z=Math.max(-3-b.min.z,Math.min(3-b.max.z,position.z)); };
  if(fit<1)warnings.push(`Uniformly reduced scale to ${scale.toFixed(3)} to fit the usable floor.`);
  clamp();
  const intersects=(at:Vec3,e:SceneObject)=>{const t=objectBounds(e);return at.x+b.min.x<t.max.x+0.06&&at.x+b.max.x>t.min.x-0.06&&at.z+b.min.z<t.max.z+0.06&&at.z+b.max.z>t.min.z-0.06 && at.y+b.min.y<t.max.y-0.01 && at.y+b.max.y>t.min.y+0.01;};
  const hitsObstacle=(at:Vec3)=>ROOM_OBSTACLES.some(t=>at.x+b.min.x<t.max.x+0.08&&at.x+b.max.x>t.min.x-0.08&&at.z+b.min.z<t.max.z+0.08&&at.z+b.max.z>t.min.z-0.08&&at.y+b.min.y<t.max.y);
  const others=existing.filter(e=>e.id!==o.id);
  const start={...position};
  const blocked=(at:Vec3)=>hitsObstacle(at)||others.some(e=>intersects(at,e));
  let clear=!blocked(position);
  for(let step=1;step<=220&&!clear;step++) {const theta=step*2.399963,r=0.18*Math.sqrt(step);position={...start,x:start.x+Math.cos(theta)*r,z:start.z+Math.sin(theta)*r};clamp();clear=!blocked(position);}
  if(!clear) { position=start;warnings.push('Floor crowded: no collision-free placement found.'); }
  return {position,warnings,scale};
}
