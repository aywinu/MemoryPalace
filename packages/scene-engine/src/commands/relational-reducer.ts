import { AssetIdSchema, SceneObjectSchema, SceneSnapshotSchema, type Endpoint, type SceneCommand, type SceneSnapshot, type SceneObject, type SceneLink } from '@memory-palace/shared';
import type { ReduceOutcome } from './scene-reducer';
import { diagramLayout } from '../relations/geometry';
import { diagramIcon } from '../relations/icons';
import { getModelLibrary } from '../library/model-library';
import { objectBounds, resolvePlacement, ROOM_OBSTACLES, withBounds } from '../primitives/placement';

export function endpointExists(scene:SceneSnapshot,e:Endpoint):boolean {
  if('position'in e)return true;
  if(scene.objects.some(o=>o.id===e.targetId))return true;
  const [id,part]=e.targetId.split('/');return !!scene.objects.find(o=>o.id===id)?.model?.parts.some(p=>p.id===part);
}
export function reduceRelational(scene:SceneSnapshot,c:SceneCommand):ReduceOutcome|undefined {
  const done=(next:SceneSnapshot,ids:string[]):ReduceOutcome=>{const checked=SceneSnapshotSchema.parse({...next,objects:next.objects.map(withBounds),revision:scene.revision+1});return {scene:checked,result:{commandId:c.commandId,action:c.action,status:'applied',affectedIds:ids,revision:checked.revision}};};
  const available=(id:string)=>{if(scene.objects.some(o=>o.id===id||o.groupId===id)||scene.links?.some(l=>l.id===id)||scene.packets?.some(p=>p.id===id))throw new Error(`id ${id} already exists`);};
  switch(c.action){
    case 'ARROW':case 'CONNECT':{
      const p=c.parameters,id=c.action==='ARROW'?c.parameters.arrowId:c.parameters.linkId;available(id);
      if(!endpointExists(scene,p.from)||!endpointExists(scene,p.to))throw new Error('Missing endpoint; use an existing object/part id or an explicit position');
      const link:SceneLink={...p,id,style:c.action==='ARROW'?'arrow':c.parameters.style};
      return done({...scene,links:[...(scene.links??[]),link]},[id]);
    }
    case 'BUILD_DIAGRAM':{
      const p=c.parameters;available(p.diagramId);
      const ids=new Set(p.nodes.map(n=>n.id));if(ids.size!==p.nodes.length||p.edges.some(e=>!ids.has(e.from)||!ids.has(e.to)||e.from===e.to))throw new Error('Diagram needs unique node ids and distinct, existing edge endpoints');
      if(p.nodes.some(n=>[n.modelKey,n.assetId,n.shape].filter(v=>v!==undefined).length>1))throw new Error('Choose one of modelKey, assetId or shape per node');
      const positions=diagramLayout({...p,center:{x:0,y:0,z:0}}),values=Object.values(positions);
      const span=(k:'x'|'y'|'z')=>Math.max(...values.map(v=>v[k]))-Math.min(...values.map(v=>v[k]))+1;
      const fit=Math.min(1,7/span('x'),3.6/span('y'),5/span('z'));
      let center=p.center??{x:0,y:0,z:0};
      if(p.placement)center=resolvePlacement(SceneObjectSchema.parse({id:p.diagramId,assetId:'cube',position:center}),scene.objects,{placement:p.placement,position:center}).position;
      const nodes:SceneObject[]=p.nodes.map(n=>{
        const v=positions[n.id]!,base=SceneObjectSchema.parse({id:`${p.diagramId}/${n.id}`,assetId:n.assetId?AssetIdSchema.parse(n.assetId):'cube',position:{x:center.x+v.x*fit,y:center.y+v.y*fit,z:center.z+v.z*fit},scale:fit,groupId:p.diagramId,label:n.label??n.id,animation:'none',...(n.color?{color:n.color}:{})});
        if(n.modelKey){const entry=getModelLibrary().find(e=>e.key===n.modelKey);if(!entry)throw new Error(`Unknown modelKey ${n.modelKey}; search_models first`);return {...base,library:{key:entry.key,path:entry.path,rawSize:entry.rawSize,height:Math.min(0.9,0.9*entry.rawSize[1]/Math.max(entry.rawSize[0],entry.rawSize[2])),animations:entry.animations}};}
        return n.assetId?base:{...base,model:{parts:diagramIcon(n.shape??'box',n.color)}};
      });
      // Keep the whole diagram on the stage: clear of the Palace Guide / furniture and of
      // existing objects. Shift it as a block (relative layout preserved).
      {
        const boxes=()=>nodes.map(n=>objectBounds(n));
        const clash=(dx:number,dz:number)=>boxes().some(b=>{const m={min:{...b.min,x:b.min.x+dx,z:b.min.z+dz},max:{...b.max,x:b.max.x+dx,z:b.max.z+dz}};
          const hit=(t:{min:{x:number;y:number;z:number};max:{x:number;y:number;z:number}})=>m.min.x<t.max.x+0.1&&m.max.x>t.min.x-0.1&&m.min.z<t.max.z+0.1&&m.max.z>t.min.z-0.1&&m.min.y<t.max.y&&m.max.y>t.min.y;
          return ROOM_OBSTACLES.some(hit)||scene.objects.some(o=>hit(objectBounds(o)))||m.min.x<-4.6||m.max.x>4||m.min.z<-3.2||m.max.z>3;});
        let best={dx:0,dz:0};
        if(clash(0,0)){
          outer: for(let r=0.25;r<=5;r+=0.25)for(let k=0;k<16;k++){const a=k/16*Math.PI*2,dx=Math.cos(a)*r,dz=Math.sin(a)*r*0.6;if(!clash(dx,dz)){best={dx,dz};break outer;}}
        }
        if(best.dx||best.dz)for(const n of nodes){n.position={...n.position,x:n.position.x+best.dx,z:n.position.z+best.dz};}
        center={...center,x:center.x+best.dx,z:center.z+best.dz};
      }
      for(const n of nodes)available(n.id);
      const links:SceneLink[]=p.edges.map((e,i)=>({id:`${p.diagramId.slice(0,65)}-edge-${i+1}`,groupId:p.diagramId,from:{targetId:`${p.diagramId}/${e.from}`},to:{targetId:`${p.diagramId}/${e.to}`},style:e.style??(e.directed?'arrow':'cable'),...(e.label?{label:e.label}:{}),sag:e.style==='cable'?0.12:0}));
      for(const l of links)available(l.id);
      return done({...scene,objects:[...scene.objects,...nodes],links:[...(scene.links??[]),...links],cameraTarget:{...center,y:center.y+0.8}},nodes.map(n=>n.id));
    }
    case 'SEND_PACKET':{
      const p=c.parameters,id=p.packetId??`packets-${scene.revision+1}`;available(id);
      if(p.path.some(targetId=>!endpointExists(scene,{targetId})))throw new Error('Packet path contains a missing endpoint');
      for(let i=1;i<p.path.length;i++){const a=p.path[i-1],b=p.path[i];if(!scene.links?.some(l=>'targetId'in l.from&&'targetId'in l.to&&((l.from.targetId===a&&l.to.targetId===b)||(l.from.targetId===b&&l.to.targetId===a))))throw new Error(`Connect ${a} to ${b} before sending packets`);}
      return done({...scene,packets:[...(scene.packets??[]),{...p,id,nonce:scene.revision+1}]},[id]);
    }
    case 'REMOVE_OBJECT':{
      const id=c.parameters.targetId;
      const removed=new Set(scene.objects.filter(o=>o.id===id||o.groupId===id).map(o=>o.id));
      const matches=(target:string)=>target===id||removed.has(target)||[...removed].some(r=>target.startsWith(`${r}/`));
      const touches=(e:Endpoint)=>'targetId'in e&&matches(e.targetId);
      const links=scene.links?.filter(l=>l.id!==id&&l.groupId!==id&&!touches(l.from)&&!touches(l.to));
      const packets=scene.packets?.filter(p=>p.id!==id&&!p.path.some(matches)&&p.path.slice(1).every((b,i)=>links?.some(l=>'targetId'in l.from&&'targetId'in l.to&&((l.from.targetId===p.path[i]&&l.to.targetId===b)||(l.to.targetId===p.path[i]&&l.from.targetId===b)))));
      const [parentId,partId]=id.split('/');
      const partOwner=removed.size?undefined:scene.objects.find(o=>o.id===parentId&&o.model?.parts.some(p=>p.id===partId));
      if(!partOwner&&!removed.size&&links?.length===scene.links?.length&&packets?.length===scene.packets?.length)return undefined;
      return done({...scene,objects:scene.objects.filter(o=>!removed.has(o.id)).map(o=>o===partOwner?{...o,model:{parts:o.model!.parts.filter(p=>p.id!==partId)}}:o),...(links?{links}:{}),...(packets?{packets}:{}),labels:scene.labels.filter(l=>!l.targetId||!matches(l.targetId)),constraints:scene.constraints?.filter(v=>!matches(v.a)&&!matches(v.b))},[id]);
    }
    default:return undefined;
  }
}
