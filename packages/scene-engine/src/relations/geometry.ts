import type { Diagram, Vec3 } from '@memory-palace/shared';
import type { Bounds } from '../primitives/placement';
export const lerpPoint = (a: Vec3, b: Vec3, t: number): Vec3 => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
export const centerOf = (b: Bounds): Vec3 => lerpPoint(b.min,b.max,0.5);
/** Ray exits the AABB toward the opposite endpoint; a small gap prevents z-fighting. */
export function surfaceAnchor(bounds: Bounds, toward: Vec3, gap=0.06): Vec3 {
  const c=centerOf(bounds),d={x:toward.x-c.x,y:toward.y-c.y,z:toward.z-c.z};
  const length=Math.hypot(d.x,d.y,d.z);if(length<1e-8)return c;
  const t=Math.min(...(['x','y','z'] as const).filter(k=>Math.abs(d[k])>1e-8).map(k=>(bounds.max[k]-bounds.min[k])/2/Math.abs(d[k])));
  return {x:c.x+d.x*(t+gap/length),y:c.y+d.y*(t+gap/length),z:c.z+d.z*(t+gap/length)};
}
export function linkPoint(a:Vec3,b:Vec3,t:number,bend=0,sag=0):Vec3 {
  const p=lerpPoint(a,b,t),dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy)||1,k=4*t*(1-t);
  return {x:p.x-dy/n*bend*k,y:p.y+dx/n*bend*k-sag*k,z:p.z};
}
/** Deterministic layouts. Cycles/disconnected components get a stable breadth-first forest. */
export function diagramLayout(d:Diagram):Record<string,Vec3> {
  const result:Record<string,Vec3>={},n=d.nodes.length,s=d.spacing,c=d.center??{x:0,y:0,z:0};
  const set=(i:number,x:number,y:number,z=0)=>{result[d.nodes[i]!.id]={x:c.x+x,y:c.y+y,z:c.z+z};};
  if(d.layout==='star'||d.layout==='ring') {
    const start=d.layout==='star'?1:0,r=Math.max(s,s*(n-start)/(2*Math.PI));
    if(start)set(0,0,0);
    for(let i=start;i<n;i++){const a=(i-start)/Math.max(1,n-start)*Math.PI*2;set(i,Math.cos(a)*r,0,Math.sin(a)*r);}
  } else if(d.layout==='tree'||d.layout==='layered') {
    const ids=new Set(d.nodes.map(v=>v.id)),seen=new Set<string>(),levels:string[][]=[];
    const roots=d.nodes.filter(v=>!d.edges.some(e=>e.to===v.id)).map(v=>v.id);
    for(const root of [...roots,...ids]){if(seen.has(root))continue;let queue=[root],depth=0;seen.add(root);
      while(queue.length){levels[depth]??=[];levels[depth]!.push(...queue);const next:string[]=[];for(const id of queue)for(const e of d.edges)if(e.from===id&&ids.has(e.to)&&!seen.has(e.to)){seen.add(e.to);next.push(e.to);}queue=next;depth++;}}
    levels.forEach((row,level)=>row.forEach((id,i)=>{result[id]={x:c.x+(i-(row.length-1)/2)*s,y:c.y+(levels.length-1-level)*d.levelGap,z:c.z};}));
  } else if(d.layout==='line') {for(let i=0;i<n;i++)set(i,(i-(n-1)/2)*s,0);}
  else {
    const cols=Math.ceil(Math.sqrt(n));
    for(let i=0;i<n;i++)set(i,(i%cols-(cols-1)/2)*s,0,(Math.floor(i/cols)-(Math.ceil(n/cols)-1)/2)*s);
    // Force layout: stable grid initialization, bounded attraction, then deterministic separation.
    if(d.layout==='force')for(let pass=0;pass<50;pass++){
      for(const e of d.edges){const a=result[e.from],b=result[e.to];if(!a||!b)continue;const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1,k=(len-s)*0.015/len;a.x+=dx*k;a.z+=dz*k;b.x-=dx*k;b.z-=dz*k;}
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const a=result[d.nodes[i]!.id]!,b=result[d.nodes[j]!.id]!,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<s){const k=(s-len)/2+0.001,ux=len?dx/len:1,uz=len?dz/len:0;a.x-=ux*k;a.z-=uz*k;b.x+=ux*k;b.z+=uz*k;}}
    }
  }
  return result;
}
export function packetDropped(seed:number,index:number,rate:number):boolean {
  let x=(seed^Math.imul(index+1,0x9e3779b9))>>>0;x=Math.imul(x^(x>>>16),0x21f0aaad);x=Math.imul(x^(x>>>15),0x735a2d97);return ((x^(x>>>15))>>>0)/4294967296<rate;
}
/** Reliable transfers retry after a visible timeout and return an ACK. No unbounded retry loops. */
export function packetPhase(elapsed:number,travel:number,dropped:boolean,reliable:boolean):{phase:'waiting'|'forward'|'drop'|'retry'|'ack'|'done';progress:number} {
  if(elapsed<0)return {phase:'waiting',progress:0};
  const lossAt=travel*0.55;
  if(dropped){if(elapsed<lossAt)return {phase:'forward',progress:elapsed/travel};if(elapsed<lossAt+0.8)return {phase:'drop',progress:0.55};if(!reliable)return {phase:'done',progress:0.55};elapsed-=lossAt+0.8;if(elapsed<travel)return {phase:'retry',progress:elapsed/travel};}
  else if(elapsed<travel)return {phase:'forward',progress:elapsed/travel};
  elapsed-=travel;
  if(reliable&&elapsed<travel)return {phase:'ack',progress:1-elapsed/travel};
  return {phase:'done',progress:1};
}
