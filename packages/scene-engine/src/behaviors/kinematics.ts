import type { Behavior, Vec3 } from '@memory-palace/shared';
export interface MotionSample { position: Vec3; yaw: number; clip: string }
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
function seed(s:string):number {let n=2166136261;for(const c of s)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;}
function random(n:number):number {const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}
/** Absolute-time, seeded paths: stable on replay, no hidden mutable RNG or frame-rate drift. */
export function sampleBehavior(b:Behavior,time:number,id:string,base:Vec3,peers:Vec3[]=[]):MotionSample {
  const speed=b.speed??0.5,period=b.period??6,r=b.radius??b.area?.radius??1.4,amp=b.amplitude??0.5;
  const center=b.area?.center??base;
  let p={...base},yaw=0,moving=false;
  const angle=time*Math.PI*2/period;
  switch(b.kind){
    case 'spin':yaw=angle;break;
    case 'hover':p.y+=Math.sin(angle)*amp;break;
    case 'bounce':p.y+=Math.abs(Math.sin(angle))*amp;break;
    case 'pendulum':{const theta=Math.sin(angle)*amp;p.x+=Math.sin(theta)*r;p.y+=r*(1-Math.cos(theta));yaw=theta;break;}
    case 'orbit':p={x:center.x+Math.sin(angle)*r,y:center.y,z:center.z+Math.cos(angle)*r};yaw=angle+Math.PI/2;moving=true;break;
    case 'follow-path':case 'patrol':{
      const path=b.path??[base,{x:base.x+1,y:base.y,z:base.z}];
      const lengths=path.map((v,i)=>{const n=path[(i+1)%path.length]!;return Math.hypot(n.x-v.x,n.y-v.y,n.z-v.z);});
      const total=lengths.reduce((a,c)=>a+c,0);let d=total ? time*speed%total:0;
      for(let i=0;i<path.length;i++){const len=lengths[i]!;if(d<=len&&len>0){const a=path[i]!,c=path[(i+1)%path.length]!;const t=d/len;p={x:mix(a.x,c.x,t),y:mix(a.y,c.y,t),z:mix(a.z,c.z,t)};yaw=Math.atan2(c.x-a.x,c.z-a.z);break;}d-=len;}moving=speed>0;break;
    }
    case 'wander':case 'graze':case 'flock':case 'swim':case 'fly':{
      const n=seed(id),walkDuration=Math.max(1,2*r/Math.max(0.05,speed)),cycle=walkDuration+(b.kind==='graze'?3:0);
      const step=Math.floor(time/cycle),t=Math.min(1,(time%cycle)/walkDuration);
      const point=(i:number)=>{if(i===0)return base;const a=random(n+i*3)*Math.PI*2,rad=Math.sqrt(random(n+i*3+1))*r;return {x:center.x+Math.cos(a)*rad,y:base.y,z:center.z+Math.sin(a)*rad};};
      const a=point(step),c=point(step+1);p={x:mix(a.x,c.x,t),y:base.y,z:mix(a.z,c.z,t)};yaw=Math.atan2(c.x-a.x,c.z-a.z);moving=t<1&&speed>0;
      if(speed===0)p={...base};
      if(b.kind==='flock')for(const other of peers){const dx=p.x-other.x,dz=p.z-other.z,d=Math.hypot(dx,dz);if(d>0.001&&d<0.7){p.x+=dx/d*(0.7-d)*0.3;p.z+=dz/d*(0.7-d)*0.3;}}
      if(b.kind==='fly'||b.kind==='swim')p.y+=Math.sin(angle+n)*amp;
      p.x=Math.max(-3.6,Math.min(3.6,p.x));p.z=Math.max(-2.6,Math.min(2.6,p.z));break;
    }
  }
  return {position:p,yaw,clip:moving?(b.kind==='fly'?'fly':b.kind==='swim'?'swim':speed>1.5?'run':'walk'):b.kind==='graze'?'eat':'idle'};
}
export function launchVelocity(speed:number,angleDeg:number,headingDeg=90):Vec3 {const a=angleDeg*Math.PI/180,h=headingDeg*Math.PI/180;return {x:speed*Math.cos(a)*Math.sin(h),y:speed*Math.sin(a),z:speed*Math.cos(a)*Math.cos(h)};}

/** Stationary behaviors preserve authored facing; spin starts from the authored yaw. */
export function behaviorYaw(kind:Behavior['kind'],baseYaw:number,sampleYaw:number):number {
  if(kind==='spin')return baseYaw+sampleYaw;
  return ['idle','hover','bounce','pendulum'].includes(kind)?baseYaw:sampleYaw;
}
