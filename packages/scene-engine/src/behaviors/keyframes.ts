import type { AnimationTrack, Keyframe, Vec3 } from '@memory-palace/shared';
export function ease(t:number,kind:AnimationTrack['easing']='linear'):number {
  switch(kind){case 'easeInOut':return t*t*(3-2*t);case 'easeOut':return 1-Math.pow(1-t,3);case 'bounce':{const n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d){t-=1.5/d;return n*t*t+0.75;}if(t<2.5/d){t-=2.25/d;return n*t*t+0.9375;}t-=2.625/d;return n*t*t+0.984375;}case 'elastic':return t===0||t===1?t:Math.pow(2,-10*t)*Math.sin((t*10-0.75)*2*Math.PI/3)+1;default:return t;}
}
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const vec=(a:Vec3,b:Vec3,t:number):Vec3=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t)});
function color(a:string,b:string,t:number):string {return '#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(lerp(parseInt(a.slice(i,i+2),16),parseInt(b.slice(i,i+2),16),t)))).toString(16).padStart(2,'0')).join('');}
/** Carries omitted channels forward, interpolates from the supplied baseline, includes pre-roll and ping-pong. */
export function sampleKeyframes(track:AnimationTrack,time:number,base:Omit<Keyframe,'t'>={}):Keyframe {
  const frames:Keyframe[]=[{...base,t:0}];for(const f of [...track.keyframes].sort((a,b)=>a.t-b.t))frames.push({...frames.at(-1),...f});
  const duration=frames.at(-1)!.t;
  let t=Math.max(0,time-(track.delayMs??0)/1000);
  if(duration>0&&track.loop){const cycle=Math.floor(t/duration);t%=duration;if(track.loop==='pingpong'&&cycle%2)t=duration-t;}else t=Math.min(t,duration);
  let a=frames[0]!,b=frames.at(-1)!;
  for(let i=1;i<frames.length;i++){b=frames[i]!;if(b.t>=t)break;a=b;}
  const k=ease(b.t===a.t?1:(t-a.t)/(b.t-a.t),track.easing),out:Keyframe={...a,t};
  if(a.position&&b.position)out.position=vec(a.position,b.position,k);
  if(a.rotationDeg&&b.rotationDeg)out.rotationDeg=vec(a.rotationDeg,b.rotationDeg,k);
  if(a.scale!==undefined&&b.scale!==undefined)out.scale=Math.max(0.0001,lerp(a.scale,b.scale,k));
  if(a.opacity!==undefined&&b.opacity!==undefined)out.opacity=Math.max(0.1,Math.min(1,lerp(a.opacity,b.opacity,k)));
  if(a.color&&b.color)out.color=color(a.color,b.color,k);
  return out;
}
