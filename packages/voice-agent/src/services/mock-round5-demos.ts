let pendingDelete: { tool: 'delete_room' | 'delete_palace'; target: string } | null = null;
/** OFFLINE SCRIPTED DEMOS ONLY. Production tools contain no lesson-specific logic. */
import type { MockContext, MockStep } from './mock-intent-parser';
const tool=(name:string,args:Record<string,unknown>):MockStep=>({tool:{name,args}});
export function networkDiagramDemo():MockStep[]{
  const nodes=[{id:'pc-a',shape:'monitor',label:'PC A'},{id:'pc-b',shape:'monitor',label:'PC B'},{id:'switch',shape:'switch',label:'Switch'},{id:'router',shape:'router',label:'Router'},{id:'server',shape:'server',label:'Server'}];
  const edges=[{from:'pc-a',to:'switch'},{from:'pc-b',to:'switch'},{from:'switch',to:'router'},{from:'router',to:'server'}];
  const steps:MockStep[]=[tool('reset_scene',{replace:'pending'}),{say:'Two identical networks: TCP on the left, UDP on the right. Packets follow the cables through the switch and router.'}];
  for(const [id,x,reliable] of [['tcp',-2,true],['udp',2,false]] as const){
    steps.push(tool('build_diagram',{diagramId:id,nodes:nodes.map(n=>({...n,color:reliable?'#62bdff':'#ffa858'})),edges,layout:'tree',center:{x,y:0,z:0},spacing:1.3,levelGap:1.3}));
    steps.push(tool('send_packet',{packetId:`${id}-packets`,path:[`${id}/pc-a`,`${id}/switch`,`${id}/router`,`${id}/server`],count:8,intervalMs:700,speed:1.4,reliable,dropRate:0.3,seed:17,color:reliable?'#62bdff':'#ffa858',label:id.toUpperCase()}));
  }
  return [...steps,tool('camera',{action:'wide'}),{say:'A lost TCP packet waits, retries, and receives an ACK. Lost UDP packets vanish. This simplified model illustrates delivery guarantees, not exact network timing.'}];
}
export function arrowsDemo():MockStep[]{return [tool('reset_scene',{replace:'pending'}),tool('spawn_object',{objectId:'force-box',assetId:'box',position:{x:0,y:1,z:0},scale:2.5,float:true}),
  tool('arrow',{arrowId:'weight',from:{targetId:'force-box'},to:{position:{x:0,y:0.1,z:0}},color:'#ff907a',label:'Gravity',animate:'grow'}),
  tool('arrow',{arrowId:'normal',from:{targetId:'force-box'},to:{position:{x:0,y:3.2,z:0}},color:'#7be2b2',label:'Normal',animate:'grow'}),
  tool('arrow',{arrowId:'push',from:{targetId:'force-box'},to:{position:{x:2.5,y:1.5,z:0}},color:'#7bbcff',label:'Push',animate:'flow'}),
  {say:'Arrowheads show the force directions: gravity down, normal up, and the push to the right. The box is a schematic; lengths are illustrative.'}];}
export function worldBuildingDemo(text:string,context:MockContext):MockStep[]|undefined {
  const camera:Record<string,string>={'zoom in':'zoom-in','zoom out':'zoom-out','show me from above':'top-down','top down':'top-down','orbit left':'orbit-left','orbit right':'orbit-right','close up':'close-up','wide view':'wide','reset camera':'reset'};
  for(const [phrase,action] of Object.entries(camera))if(text.includes(phrase))return [tool('camera',{action})];
  if(/give me a tour|tour (of )?(my|the) world/.test(text))return [tool('camera',{action:'tour'})];
  const preset=text.match(/(?:make it|set time to|make the world) (dawn|day|golden|dusk|night)/)?.[1];if(preset)return [tool('set_time_of_day',{preset}),{say:`The world is now set to ${preset}.`}];
  const deletion=text.match(/(?:delete|remove|borra|elimina) (?:the |el |la )?(.+?) (palace|island|room|palacio|isla|sala)$/);
  if(deletion){pendingDelete={tool:/room|sala/.test(deletion[2]!)?'delete_room':'delete_palace',target:deletion[1]!};return [tool(pendingDelete.tool,{target:pendingDelete.target,confirm:false})];}
  if(pendingDelete&&/^(yes|yeah|confirm|do it|s[ií]|vale|confirmo)\b/.test(text)){const p=pendingDelete;pendingDelete=null;return [tool(p.tool,{target:p.target,confirm:true})];}
  const movement=text.match(/move (?:the )?(.+?)(?: island| palace)? (left|right|closer|further|up|down)$/);if(movement)return [tool('move_palace',{target:movement[1],direction:movement[2]})];
  if(/put dinosaurs on/.test(text)){const target=text.match(/on (?:the )?(.+?)(?: island| palace)?$/)?.[1];return [tool('decorate_world',{target,items:[{modelKey:'dinosaurs-pack-trex',count:3,placement:'front',behavior:{kind:'wander',speed:0.2}}]}),tool('camera',{action:'look-at',target})];}
  if(/add trees and a fountain/.test(text))return [{say:'The local library has a stone well. I will use that as the water feature alongside four trees.'},tool('decorate_world',{items:[{assetId:'tree',count:4,placement:'around'},{modelKey:'medieval-village-pack-well',placement:'front'}]})];
  const style=text.match(/\b(meadow|forest|desert|snowy|snow|volcanic|tropical|crystal|autumn)\b/)?.[1],landmark=text.match(/\b(castle|church|tower|market|windmill|library|observatory|temple)\b/)?.[1];
  if(/\b(create|build|new)\b.*\b(island|palace)\b/.test(text)&&style){
    const name=(text.match(/(?:snowy|snow|meadow|forest|desert|volcanic|tropical|crystal|autumn) (.+?) (?:island|palace)/)?.[1]??'New Subject').replace(/\b\w/g,c=>c.toUpperCase());
    return [tool('create_palace',{name,appearance:{islandStyle:style==='snowy'?'snow':style,...(landmark?{landmark}:{})}}),tool('camera',{action:'look-at',target:name}),{say:'Your new island is ready. We can add rooms and decorations next.'}];
  }
  if(/^make |^give /.test(text)&&(style||landmark)){
    const target=text.match(/^(?:make|give) (?:the )?(.+?)(?: island| palace)? (?:a |an )?(?:meadow|forest|desert|snowy|snow|volcanic|tropical|crystal|autumn|castle|church|tower|market|windmill|library|observatory|temple)/)?.[1];
    return [tool('customize_palace',{...(target&&target!=='this'?{target}:{}),appearance:{...(style?{islandStyle:style==='snowy'?'snow':style}:{}),...(landmark?{landmark}:{})}}),tool('camera',{action:'look-at',...(target&&target!=='this'?{target}:{})})];
  }
  if(/\barrows? demo\b|forces on a box/.test(text))return [...(context.location.location.view==='room'?[]:[tool('select_room',{target:'Gravity'})]),...arrowsDemo()];
  return undefined;
}
