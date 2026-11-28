import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { SceneLink, SceneSnapshot, Vec3 } from '@memory-palace/shared';
import { curveFor } from './live-endpoints';
import { TextSprite } from '../labels/TextSprite';
import { ObjectBoundary } from '../rooms/ObjectBoundary';
import { packetDropped, packetPhase } from './geometry';

const up=new THREE.Vector3(0,1,0);
function LinkView({link,snapshot,low}:{link:SceneLink;snapshot:SceneSnapshot;low:boolean}){
  const root=useThree(s=>s.scene),segments=low?16:32,mesh=useRef<THREE.InstancedMesh>(null),head=useRef<THREE.Mesh>(null),tail=useRef<THREE.Mesh>(null),label=useRef<THREE.Group>(null),flow=useRef<THREE.Mesh>(null),time=useRef(0);
  const scratch=useMemo(()=>({object:new THREE.Object3D(),a:new THREE.Vector3(),b:new THREE.Vector3(),d:new THREE.Vector3()}),[]);
  useFrame((_,dt)=>{
    time.current+=dt;const curve=curveFor(link,snapshot,root),m=mesh.current;if(!m)return;m.visible=!!curve;if(head.current)head.current.visible=!!curve;if(tail.current)tail.current.visible=!!curve;if(label.current)label.current.visible=!!curve;if(!curve)return;
    const growth=link.animate==='grow'?Math.min(1,time.current/0.8):1,width=(link.thickness??(link.style==='beam'?0.06:0.025))*(link.animate==='pulse'?1+0.3*Math.sin(time.current*6):1);
    for(let i=0;i<segments;i++){const a=curve(i/segments*growth),b=curve((i+1)/segments*growth);scratch.a.set(a.x,a.y,a.z);scratch.b.set(b.x,b.y,b.z);scratch.d.subVectors(scratch.b,scratch.a);scratch.object.position.copy(scratch.a).add(scratch.b).multiplyScalar(0.5);scratch.object.quaternion.setFromUnitVectors(up,scratch.d.clone().normalize());scratch.object.scale.set(width,link.style==='dashed'&&i%2===1?0:scratch.d.length(),width);scratch.object.updateMatrix();m.setMatrixAt(i,scratch.object.matrix);}m.instanceMatrix.needsUpdate=true;
    const arrow=(ref:THREE.Mesh|null,t:number,back:number)=>{if(!ref)return;const p=curve(t),q=curve(back),dir=new THREE.Vector3(p.x-q.x,p.y-q.y,p.z-q.z).normalize(),h=Math.min(0.22,width*7);ref.quaternion.setFromUnitVectors(up,dir);ref.position.set(p.x,p.y,p.z).addScaledVector(dir,-h/2);ref.scale.set(h*0.45,h,h*0.45);};
    arrow(head.current,growth,Math.max(0,growth-0.02));arrow(tail.current,0,0.02);
    const mid=curve(0.5);label.current?.position.set(mid.x,mid.y+0.18,mid.z);
    if(flow.current){const p=curve((time.current*0.4)%1);flow.current.position.set(p.x,p.y,p.z);}
  });
  const color=link.color??'#69d6e8';
  return <group><instancedMesh ref={mesh} args={[undefined,undefined,segments]} frustumCulled={false}><cylinderGeometry args={[1,1,1,low?5:8]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={link.style==='beam'?1.3:0.25}/></instancedMesh>
    {(link.style==='arrow'||link.style==='double-arrow')&&<mesh ref={head}><coneGeometry args={[1,1,12]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3}/></mesh>}
    {link.style==='double-arrow'&&<mesh ref={tail}><coneGeometry args={[1,1,12]}/><meshStandardMaterial color={color}/></mesh>}
    {link.label&&<group ref={label}><TextSprite text={link.label} height={0.16}/></group>}
    {link.animate==='flow'&&<mesh ref={flow}><sphereGeometry args={[0.06,8,8]}/><meshBasicMaterial color="#ffffff" toneMapped={false}/></mesh>}
  </group>;
}
type Packet=NonNullable<SceneSnapshot['packets']>[number];
function PacketView({request,index,snapshot}:{request:Packet;index:number;snapshot:SceneSnapshot}){
  const root=useThree(s=>s.scene),ref=useRef<THREE.Group>(null),body=useRef<THREE.Mesh>(null),ack=useRef<THREE.Group>(null),retry=useRef<THREE.Group>(null),elapsed=useRef(0);
  useFrame((_,dt)=>{elapsed.current+=dt;const g=ref.current;if(!g)return;
    const routes:Array<{curve:(t:number)=>Vec3;length:number}>=[];
    for(let i=1;i<request.path.length;i++){
      const a=request.path[i-1]!,b=request.path[i]!,link=snapshot.links?.find(l=>'targetId'in l.from&&'targetId'in l.to&&((l.from.targetId===a&&l.to.targetId===b)||(l.from.targetId===b&&l.to.targetId===a)));
      const curve=link?curveFor(link,snapshot,root):undefined;if(!link||!curve){g.visible=false;return;}
      const reverse='targetId'in link.from&&link.from.targetId!==a,fn=(t:number)=>curve(reverse?1-t:t);let length=0,prev=fn(0);for(let j=1;j<=16;j++){const p=fn(j/16);length+=Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z);prev=p;}routes.push({curve:fn,length});
    }
    const total=routes.reduce((n,r)=>n+r.length,0),travel=Math.max(0.1,total/request.speed),state=packetPhase(elapsed.current-index*request.intervalMs/1000,travel,packetDropped(request.seed,index,request.dropRate),request.reliable);
    g.visible=state.phase!=='done'&&state.phase!=='waiting';let distance=state.progress*total,p=routes[0]?.curve(0);for(const r of routes){if(distance<=r.length){p=r.curve(distance/Math.max(r.length,0.001));break;}distance-=r.length;p=r.curve(1);}if(p)g.position.set(p.x,p.y,p.z);
    if(body.current){body.current.scale.setScalar(state.phase==='drop'?2.5:1);const mat=body.current.material as THREE.MeshBasicMaterial;mat.color.set(state.phase==='ack'?'#9cffbc':state.phase==='drop'?'#ff826e':request.color??'#ffe18e');mat.opacity=state.phase==='drop'?0.3:1;}
    if(ack.current)ack.current.visible=state.phase==='ack';if(retry.current)retry.current.visible=state.phase==='retry';
  });
  return <group ref={ref} visible={false}><mesh ref={body}><sphereGeometry args={[0.085,10,8]}/><meshBasicMaterial color={request.color??'#ffe18e'} toneMapped={false} transparent/></mesh><TextSprite text={`${request.label??''} ${index+1}`.trim()} position={[0,0.18,0]} height={0.14}/><group ref={ack} visible={false}><TextSprite text="ACK" position={[0,-0.18,0]} height={0.12}/></group><group ref={retry} visible={false}><TextSprite text="retry" position={[0,-0.18,0]} height={0.12}/></group></group>;
}
export function RelationLayer({scene,low}:{scene:SceneSnapshot;low:boolean}){
  return <group>{scene.links?.map(link=><ObjectBoundary key={link.id} name={link.id}><LinkView link={link} snapshot={scene} low={low}/></ObjectBoundary>)}{scene.packets?.flatMap(p=>Array.from({length:p.count},(_,i)=><ObjectBoundary key={`${p.id}:${p.nonce}:${i}`} name={p.id}><PacketView request={p} index={i} snapshot={scene}/></ObjectBoundary>))}</group>;
}
