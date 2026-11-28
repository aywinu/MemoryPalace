import { AnimationTrackSchema, PlotSchema, SceneObjectSchema, type SceneCommand, type SceneObject, type SceneSnapshot, type ExpandedPart } from '@memory-palace/shared';
import type { ReduceOutcome } from './scene-reducer';
import { expandParts } from '../primitives/generators';
import { facingYaw, origin, resolvePlacement, withBounds, objectBounds, rotate, partBounds } from '../primitives/placement';
import { samplePlot } from '../primitives/plot';
import { getModelLibrary, searchModels } from '../library/model-library';
import { launchVelocity } from '../behaviors/kinematics';

function result(scene:SceneSnapshot,command:SceneCommand,objects:SceneObject[],ids:string[],extra:Partial<SceneSnapshot>={}):ReduceOutcome {
  if(objects.length>300)throw new Error('scene exceeds 300 objects');
  if(objects.reduce((n,o)=>n+(o.model?.parts.length??0),0)>1500)throw new Error('scene exceeds 1500 parts');
  const next={...scene,...extra,objects:objects.map(withBounds),revision:scene.revision+1};
  return {scene:next,result:{commandId:command.commandId,action:command.action,status:'applied',affectedIds:ids,revision:next.revision}};
}
function reject(scene:SceneSnapshot,c:SceneCommand,message:string,candidates?:string[]):ReduceOutcome {return {scene,result:{commandId:c.commandId,action:c.action,status:'rejected',affectedIds:[],revision:scene.revision,error:{code:'NOT_FOUND',message,...(candidates?{candidates}:{})}}};}
function reveal(parts:ExpandedPart[],build?:{mode:string;staggerMs:number},nonce=0):ExpandedPart[]{return parts.map((p,i)=>({...p,revealMs:build?.mode==='sequential'?i*build.staggerMs:0,nonce}));}
export function partWorldPosition(object:SceneObject,part:ExpandedPart) {const b=partBounds(part);const r=rotate({x:(b.min.x+b.max.x)/2*object.scale,y:(b.min.y+b.max.y)/2*object.scale,z:(b.min.z+b.max.z)/2*object.scale},object.rotationDeg??{x:0,y:object.rotationY*180/Math.PI,z:0});return {x:object.position.x+r.x,y:object.position.y+r.y,z:object.position.z+r.z};}
export function reduceCreative(scene:SceneSnapshot,c:SceneCommand):ReduceOutcome|undefined {
  if('targetId' in c.parameters && typeof c.parameters.targetId==='string' && c.parameters.targetId.includes('/') && !scene.objects.some(o=>o.id===('targetId' in c.parameters ? c.parameters.targetId : undefined))) {
    const [id,partId]=c.parameters.targetId.split('/');
    const object=scene.objects.find(o=>o.id===id),part=object?.model?.parts.find(p=>p.id===partId);
    if(!object||!part)return reject(scene,c,`missing part ${c.parameters.targetId}`);
    let next={...part};
    switch(c.action){
      case 'HIGHLIGHT_OBJECT':next={...part,highlighted:c.parameters.enabled,...(c.parameters.color?{highlightColor:c.parameters.color}:{})};break;
      case 'ANIMATE':next={...part,track:AnimationTrackSchema.parse(c.parameters),nonce:scene.revision+1};break;
      case 'PLAY_ANIMATION':next={...part,animation:c.parameters.animation,animationLoop:c.parameters.loop,nonce:scene.revision+1};break;
      case 'TRANSFORM_OBJECT':{const p=c.parameters;const factor=p.scale??1;next={...part,size:{x:part.size.x*factor,y:part.size.y*factor,z:part.size.z*factor},...(part.points?{points:part.points.map(v=>({x:v.x*factor,y:v.y*factor,z:v.z*factor})),radius:(part.radius??0.035)*factor}:{}),...(p.rotationDeg?{rotationDeg:p.rotationDeg}:p.facing?{rotationDeg:{x:0,y:facingYaw(p.facing),z:0}}:p.rotationY!==undefined?{rotationDeg:{x:0,y:p.rotationY*180/Math.PI,z:0}}:{}),...(p.color?{color:p.color}:{})};break;}
      case 'MOVE_OBJECT':{const to=c.parameters.to??c.parameters.position;if(!to)throw new Error('part movement needs local to/position');next={...part,position:to};break;}
      case 'SET_CAMERA_TARGET':return result(scene,c,scene.objects,[c.parameters.targetId],{cameraTarget:partWorldPosition(object,part)});
      case 'SHOW_LABEL':return result(scene,c,scene.objects,[c.parameters.labelId],{labels:[...scene.labels.filter(l=>l.id!==c.parameters.labelId),{id:c.parameters.labelId,text:c.parameters.text,targetId:c.parameters.targetId}]});
      case 'REMOVE_OBJECT':return result(scene,c,scene.objects.map(o=>o.id===id?{...o,model:{parts:o.model!.parts.filter(p=>p.id!==partId)}}:o),[c.parameters.targetId],{labels:scene.labels.filter(l=>l.targetId!==c.parameters.targetId)});
      default:throw new Error('this command requires a whole object target');
    }
    return result(scene,c,scene.objects.map(o=>o.id===id?{...o,model:{parts:o.model!.parts.map(p=>p.id===partId?next:p)}}:o),[c.parameters.targetId]);
  }
  switch(c.action){
    case 'BUILD_MODEL':case 'PLOT_FUNCTION':case 'SPAWN_MODEL':{
      const p=c.parameters,id=c.action==='BUILD_MODEL'?c.parameters.modelId:c.action==='PLOT_FUNCTION'?c.parameters.plotId:c.parameters.objectId;
      const count=c.action==='SPAWN_MODEL'?c.parameters.count:1;
      if(scene.objects.some(o=>o.id===id||o.groupId===id||Array.from({length:count},(_,i)=>`${id}-${i+1}`).includes(o.id)))throw new Error(`id ${id} already exists`);
      const created:SceneObject[]=[];const warnings:string[]=[];
      let entry;
      if(c.action==='SPAWN_MODEL'){entry=getModelLibrary().find(e=>e.key===c.parameters.modelKey);if(!entry)return reject(scene,c,`Unknown modelKey ${c.parameters.modelKey}; search_models first`,searchModels(getModelLibrary(),c.parameters.modelKey,5).map(e=>e.key));}
      for(let i=0;i<count;i++) {
        let object:SceneObject=SceneObjectSchema.parse({id:count===1?id:`${id}-${i+1}`,assetId:'cube',position:origin(),animation:'none',...(p.label?{label:p.label}:{})});
        if(c.action==='BUILD_MODEL'){
          const p=c.parameters,parts=expandParts(p.parts,p.generator);
          if(!parts.length)throw new Error('BUILD_MODEL needs parts or a generator');
          object={...object,model:{parts:reveal(parts,p.build,scene.revision+1)},scale:p.scale??1,...(p.physics?{physics:p.physics}:{})};
        }
        if(c.action==='PLOT_FUNCTION'){samplePlot(c.parameters);object={...object,assetId:'graph-axes',plot:PlotSchema.parse(c.parameters)};}
        if(c.action==='SPAWN_MODEL'&&entry){const p=c.parameters;object={...object,library:{key:entry.key,path:entry.path,rawSize:entry.rawSize,height:(p.height??1.3)*(count>1?1+(i%3-1)*0.045:1),animations:entry.animations,...(p.animation?{clip:p.animation}:{})},...(count>1?{groupId:id}:{}),...(p.behavior?{behavior:p.behavior}:{}),...(p.physics?{physics:p.physics}:{})};}
        if('rotationDeg'in p||'facing'in p){const rot=('rotationDeg'in p?p.rotationDeg:undefined)??{x:0,y:facingYaw('facing'in p?p.facing:undefined),z:0};object={...object,rotationDeg:rot,rotationY:rot.y*Math.PI/180};}
        const offset=i?{x:(p.position?.x??0)+(i%3-1)*1.5,y:p.position?.y??0,z:(p.position?.z??0)+Math.floor(i/3)*1.6}:p.position;
        const placed=resolvePlacement(object,[...scene.objects,...created],{...p,...(offset?{position:offset}:{})});
        object=withBounds({...object,position:placed.position,scale:placed.scale});warnings.push(...placed.warnings);created.push(object);
      }
      const out=result(scene,c,[...scene.objects,...created],created.map(o=>o.id));out.result.resolvedPosition=created[0]!.position;
      const b=objectBounds(created[0]!);out.result.cameraSuggestion={action:'SET_CAMERA_TARGET',parameters:{targetId:created[0]!.id},distance:Math.max(4,(b.max.y-b.min.y)*2,(b.max.x-b.min.x)*1.6)};
      if(warnings.length)out.result.warnings=[...new Set(warnings)];return out;
    }
    case 'ADD_PARTS':case 'REMOVE_PARTS':{
      const p=c.parameters,object=scene.objects.find(o=>o.id===p.modelId);
      if(!object?.model)return reject(scene,c,`no built model ${p.modelId}`);
      let parts=object.model.parts;
      if(c.action==='ADD_PARTS'){parts=[...parts,...reveal(expandParts(c.parameters.parts,undefined,parts.map(p=>p.id)),c.parameters.build,scene.revision+1)];if(parts.length>400)throw new Error('model exceeds 400 expanded parts');}
      else {const missing=c.parameters.partIds.filter(id=>!parts.some(p=>p.id===id));if(missing.length)return reject(scene,c,`unknown parts ${missing.join(', ')}`);const ids=c.parameters.partIds;parts=parts.filter(p=>!ids.includes(p.id));}
      return result(scene,c,scene.objects.map(o=>o===object?{...o,model:{parts}}:o),[p.modelId],{labels:scene.labels.filter(l=>!l.targetId?.startsWith(`${p.modelId}/`)||parts.some(p=>l.targetId===`${object.id}/${p.id}`))});
    }
    case 'SET_BEHAVIOR':case 'ANIMATE':case 'APPLY_IMPULSE':case 'LAUNCH':{
      const p=c.parameters,objects=scene.objects.filter(o=>o.id===p.targetId||o.groupId===p.targetId);if(!objects.length)return reject(scene,c,`missing target ${p.targetId}`);
      if(c.action==='ANIMATE'&&c.parameters.keyframes.some((f,i,a)=>i>0&&f.t<=a[i-1]!.t))throw new Error('keyframe times must strictly increase');
      const updated=scene.objects.map(o=>{if(!objects.includes(o))return o;
        switch(c.action){
          case 'SET_BEHAVIOR':return {...o,behavior:c.parameters.behavior,animationNonce:o.animationNonce+1};
          case 'ANIMATE':return {...o,track:AnimationTrackSchema.parse(c.parameters),animationNonce:o.animationNonce+1};
          case 'APPLY_IMPULSE':if(o.physics?.body!=='dynamic')throw new Error('APPLY_IMPULSE requires a dynamic physics body');return {...o,impulse:{value:c.parameters.impulse,...(c.parameters.torque?{torque:c.parameters.torque}:{}),nonce:scene.revision+1}};
          case 'LAUNCH':if(o.physics?.body!=='dynamic')throw new Error('LAUNCH requires a dynamic physics body');return {...o,launch:{velocity:launchVelocity(c.parameters.speed,c.parameters.angleDeg,c.parameters.headingDeg),nonce:scene.revision+1,trail:c.parameters.trail,velocityArrow:c.parameters.velocityArrow}};
        }
      });return result(scene,c,updated,objects.map(o=>o.id));
    }
    case 'SET_PHYSICS':return result(scene,c,scene.objects,[],{environment:{...scene.environment,gravity:(c.parameters.gravity?.y??-9.81)!==0,physics:{enabled:c.parameters.enabled,gravity:c.parameters.gravity??{x:0,y:-9.81,z:0},timeScale:c.parameters.timeScale??1}}});
    case 'ADD_CONSTRAINT':{
      const p=c.parameters,a=scene.objects.find(o=>o.id===p.a),b=scene.objects.find(o=>o.id===p.b);if(!a?.physics||!b?.physics)return reject(scene,c,'constraints require two existing physics bodies');if(p.a===p.b)throw new Error('constraint endpoints must differ');if((scene.constraints?.length??0)>=100)throw new Error('scene exceeds 100 constraints');return result(scene,c,scene.objects,[p.a,p.b],{constraints:[...(scene.constraints??[]),p]});
    }
    default:return undefined;
  }
}
