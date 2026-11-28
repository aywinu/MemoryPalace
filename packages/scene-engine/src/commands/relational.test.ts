import { describe, expect, it } from 'vitest';
import { SceneSnapshotSchema } from '@memory-palace/shared';
import { SceneController } from './scene-controller';
const run=(s:SceneController,action:string,parameters:unknown)=>s.execute({version:1,commandId:`test-${s.getSnapshot().revision}`,action,parameters});
const diagram={diagramId:'net',nodes:[{id:'pc',shape:'monitor'},{id:'hub',shape:'switch'},{id:'server',shape:'server'}],edges:[{from:'pc',to:'hub'},{from:'hub',to:'server'}],layout:'line'};
describe('relational commands',()=>{
  it('persists a diagram, addresses nodes, sends packets and removes connected data',()=>{
    const s=new SceneController();expect(run(s,'BUILD_DIAGRAM',diagram).status).toBe('applied');
    expect(s.getSnapshot().objects.map(o=>o.id)).toEqual(['net/pc','net/hub','net/server']);
    expect(run(s,'HIGHLIGHT_OBJECT',{targetId:'net/pc'}).status).toBe('applied');
    expect(run(s,'MOVE_OBJECT',{targetId:'net/pc',to:{x:-2,y:1,z:0}}).status).toBe('applied');
    expect(run(s,'SEND_PACKET',{packetId:'flow',path:['net/pc','net/hub','net/server'],dropRate:0.3,reliable:true}).status).toBe('applied');
    expect(SceneSnapshotSchema.parse(JSON.parse(JSON.stringify(s.getSnapshot())))).toEqual(s.getSnapshot());
    expect(run(s,'REMOVE_OBJECT',{targetId:'net/hub'}).status).toBe('applied');
    expect(s.getSnapshot().links).toHaveLength(0);expect(s.getSnapshot().packets).toHaveLength(0);
    s.dispose();
  });
  it('rejects invalid endpoints, duplicate nodes, unknown edges, missing paths and limits atomically',()=>{
    const s=new SceneController(),initial=s.getSnapshot();
    for(const [action,parameters] of [
      ['ARROW',{arrowId:'a',from:{targetId:'missing'},to:{position:{x:1,y:0,z:0}}}],
      ['BUILD_DIAGRAM',{...diagram,nodes:[{id:'a'},{id:'a'}]}],
      ['BUILD_DIAGRAM',{...diagram,edges:[{from:'pc',to:'absent'}]}],
      ['SEND_PACKET',{path:['a','b'],count:21}],
    ] as const){expect(run(s,action,parameters).status).toBe('rejected');expect(s.getSnapshot()).toBe(initial);}
    run(s,'BUILD_DIAGRAM',diagram);const before=s.getSnapshot();expect(run(s,'SEND_PACKET',{path:['net/pc','net/server']}).status).toBe('rejected');expect(s.getSnapshot()).toBe(before);s.dispose();
  });
  it('allows explicit coordinates and model/part endpoints; removes link IDs independently',()=>{
    const s=new SceneController();run(s,'BUILD_MODEL',{modelId:'assembly',parts:[{id:'tip',shape:'box',size:{x:1,y:1,z:1},position:{x:0,y:1,z:0}}]});
    expect(run(s,'ARROW',{arrowId:'force',from:{targetId:'assembly/tip'},to:{position:{x:2,y:1,z:0}},curved:0.5,animate:'grow'}).status).toBe('applied');
    expect(run(s,'REMOVE_OBJECT',{targetId:'force'}).status).toBe('applied');expect(s.getSnapshot().objects).toHaveLength(1);expect(s.getSnapshot().links).toHaveLength(0);s.dispose();
  });
});
it('removes a model part and its dependent edges together',()=>{
  const s=new SceneController();run(s,'BUILD_MODEL',{modelId:'m',parts:[{id:'a',shape:'box',size:{x:1,y:1,z:1},position:{x:0,y:1,z:0}}]});
  run(s,'CONNECT',{linkId:'edge',from:{targetId:'m/a'},to:{position:{x:2,y:2,z:0}},style:'line'});
  expect(run(s,'REMOVE_OBJECT',{targetId:'m/a'}).status).toBe('applied');expect(s.getSnapshot().objects[0]!.model!.parts).toHaveLength(0);expect(s.getSnapshot().links).toHaveLength(0);s.dispose();
});
