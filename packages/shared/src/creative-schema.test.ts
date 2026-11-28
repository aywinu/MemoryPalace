import { describe, expect, it } from 'vitest';
import { EXAMPLE_DNA_SCRIPT } from './fixtures';
import { SceneCommandSchema, SceneSnapshotSchema, createEmptyScene } from './scene-schema';
const part={id:'unit',shape:'sphere',size:{x:0.3,y:0.3,z:0.3},position:{x:0,y:0.2,z:0}};
const valid:Record<string,unknown>={
  BUILD_MODEL:{modelId:'dna',generator:{kind:'helix',turns:2,height:2,radius:0.5,rungs:20,double:true}},
  ADD_PARTS:{modelId:'dna',parts:[part]},REMOVE_PARTS:{modelId:'dna',partIds:['unit']},
  PLOT_FUNCTION:{plotId:'f',fn:'sine',coefficients:{},domain:{min:-3,max:3}},
  SPAWN_MODEL:{objectId:'cow',modelKey:'animals-pack-cow',facing:'camera',placement:{slot:'center'}},
  SET_BEHAVIOR:{targetId:'cow',behavior:{kind:'graze'}},
  ANIMATE:{targetId:'dna/unit',keyframes:[{t:0,scale:1},{t:1,scale:2}],loop:'pingpong'},
  SET_PHYSICS:{enabled:true,gravity:{x:0,y:-1.62,z:0}},APPLY_IMPULSE:{targetId:'ball',impulse:{x:1,y:2,z:0}},
  LAUNCH:{targetId:'ball',speed:5,angleDeg:45,trail:true},ADD_CONSTRAINT:{kind:'rope',a:'pivot',b:'ball',length:2},
};
const parse=(action:string,parameters:unknown)=>SceneCommandSchema.safeParse({version:1,commandId:'test',action,parameters});
describe('Round 4 contracts',()=>{
  it.each(Object.entries(valid))('%s accepts its new payload', (a,p)=>expect(parse(a,p).success).toBe(true));
  it.each(Object.keys(valid))('%s rejects missing fields',a=>expect(parse(a,{}).success).toBe(false));
  it('rejects input, expansion, shape, generator, motion and plot limits',()=>{
    for(const parts of [Array(81).fill(part),[{...part,repeat:{count:51,offset:part.position}}],[{...part,text:'not text'}],[{...part,shape:'tube'}],[part,part]]) expect(parse('BUILD_MODEL',{modelId:'m',parts}).success).toBe(false);
    expect(parse('BUILD_MODEL',{modelId:'m',generator:{kind:'grid',rows:50,cols:50,shape:'box',size:part.size,spacing:1}}).success).toBe(false);
    expect(parse('BUILD_MODEL',{modelId:'m',generator:{kind:'tree',depth:5,branching:3}}).success).toBe(false);
    expect(parse('SPAWN_MODEL',{objectId:'cow',modelKey:'../../cow',count:21}).success).toBe(false);
    expect(parse('PLOT_FUNCTION',{...valid.PLOT_FUNCTION as object,samples:201}).success).toBe(false);
    expect(parse('PLOT_FUNCTION',{...valid.PLOT_FUNCTION as object,domain:{min:3,max:3}}).success).toBe(false);
    expect(parse('ANIMATE',{targetId:'m',keyframes:[{t:1},{t:0}]}).success).toBe(false);
    expect(parse('SET_PHYSICS',{enabled:true,timeScale:3}).success).toBe(false);
    expect(parse('SET_BEHAVIOR',{targetId:'m',behavior:{kind:'javascript'}}).success).toBe(false);
  });
  it('validates the documented DNA fixture',()=>{for(const c of EXAMPLE_DNA_SCRIPT)expect(SceneCommandSchema.safeParse(c).success).toBe(true);});
  it('keeps old snapshots and old spawn/move/radian commands',()=>{
    expect(SceneSnapshotSchema.parse(createEmptyScene())).toEqual(createEmptyScene());
    expect(parse('SPAWN_OBJECT',{objectId:'ball',assetId:'ball',position:{x:0,y:1,z:0}}).success).toBe(true);
    expect(parse('MOVE_OBJECT',{targetId:'ball',to:{x:1,y:1,z:0}}).success).toBe(true);
    expect(parse('TRANSFORM_OBJECT',{targetId:'ball',rotationY:Math.PI}).success).toBe(true);
  });
});
