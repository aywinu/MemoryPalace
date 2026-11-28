import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SceneObjectSchema, SceneSnapshotSchema, PlotSchema, createEmptyScene, type Generator, type Part } from '@memory-palace/shared';
import { expandGenerator, expandParts } from '../primitives/generators';
import { resolvePlacement, withBounds, objectBounds } from '../primitives/placement';
import { samplePlot } from '../primitives/plot';
import { setModelLibrary, searchModels, resolveAnimation, type LibraryEntry } from '../library/model-library';
import { sampleBehavior, launchVelocity, behaviorYaw } from '../behaviors/kinematics';
import { sampleKeyframes } from '../behaviors/keyframes';
import { SceneController } from './scene-controller';
const library=(JSON.parse(readFileSync(new URL('../../../../apps/web/public/assets/model-library.json',import.meta.url),'utf8')) as {models:LibraryEntry[]}).models;
const part:Part={id:'atom',shape:'sphere',size:{x:0.4,y:0.4,z:0.4},position:{x:0,y:0.2,z:0},color:'#ffaa44'};
const object=(id='a')=>withBounds(SceneObjectSchema.parse({id,assetId:'cube',position:{x:0,y:0,z:0}}));
const helix:Generator={kind:'helix',turns:2,height:2,radius:0.5,rungs:20,double:true};
describe('procedural geometry',()=>{
  it('deterministically expands every generator with predictable counts',()=>{
    const cases:[Generator,number][]=[[helix,42],[{kind:'tree',depth:4,branching:3},241],[{kind:'grid',rows:2,cols:3,layers:2,spacing:0.5,shape:'box',size:part.size},12],[{kind:'radial',count:8,radius:1,shape:'sphere',size:part.size},8],[{kind:'stack',count:5,gap:0.1,shape:'box',size:part.size},5],[{kind:'chain',count:7,spacing:0.5,curve:'wave',shape:'sphere',size:part.size},7],[{kind:'molecule',atoms:[{id:'o',position:part.position},{id:'h',position:{x:1,y:0,z:0}}],bonds:[['o','h']]},3]];
    for(const [g,n] of cases){expect(expandGenerator(g)).toEqual(expandGenerator(g));expect(expandGenerator(g)).toHaveLength(n);}
    expect(expandGenerator(helix).filter(p=>p.id.startsWith('rung-'))).toHaveLength(40);
  });
  it('expands repeat and rejects collisions and excessive allocations',()=>{
    const parts=expandParts([{...part,repeat:{count:3,offset:{x:1,y:0,z:0},rotationStepDeg:{x:0,y:90,z:0},colorCycle:['#ff0000','#00ff00']}}]);expect(parts[2]).toMatchObject({id:'atom-3',position:{x:2},rotationDeg:{y:180},color:'#ff0000'});
    expect(()=>expandParts([part,part])).toThrow('unique');
    expect(()=>expandGenerator({kind:'grid',rows:50,cols:50,spacing:1,shape:'box',size:part.size})).toThrow('400');
  });
});
describe('spatial placement',()=>{
  it('resolves all slots, offsets, sides and floor snapping',()=>{
    const o=object();
    for(const slot of ['center','left','right','front','back','front-left','front-right','back-left','back-right','stage'] as const){const p=resolvePlacement(o,[],{placement:{slot}}).position;expect(p.x).toBeGreaterThanOrEqual(-4);expect(p.z).toBeGreaterThanOrEqual(-3);expect(p.y).toBe(0);}
    const front=resolvePlacement(object('b'),[o],{placement:{relativeTo:'a',side:'front',gap:0.5}}).position;expect(front.z).toBeCloseTo(0.9);
    expect(resolvePlacement(object('b'),[o],{placement:{relativeTo:'a',side:'behind'}}).position.z).toBeLessThan(0);
    expect(resolvePlacement(object('b'),[o],{placement:{relativeTo:'a',side:'left'}}).position.x).toBeLessThan(0);
    expect(resolvePlacement(object('b'),[o],{placement:{relativeTo:'a',side:'right'}}).position.x).toBeGreaterThan(0);
    expect(resolvePlacement(object('b'),[o],{placement:{relativeTo:'a',side:'above',gap:0.3}}).position.y).toBeCloseTo(0.7);
    expect(resolvePlacement(object('b'),[o],{placement:{relativeTo:'a',side:'on'}}).position.y).toBeCloseTo(0.4);
    expect(resolvePlacement(object('b'),[o],{placement:{relativeTo:'a',side:'below'}}).position.y).toBeLessThan(0);
    expect(resolvePlacement(o,[],{placement:{slot:'left'},position:{x:0.2,y:1,z:0}}).position).toEqual({x:-2.0999999999999996,y:1,z:0});
  });
  it('accounts for rotated parts, clamps edges and separates overlaps',()=>{
    const built={...object(),model:{parts:expandParts([{...part,shape:'box',position:{x:0,y:0,z:0},size:{x:2,y:1,z:0.5},rotationDeg:{x:0,y:90,z:0}}])}};
    expect(objectBounds(built).max.z).toBeCloseTo(1);
    expect(resolvePlacement(built,[],{}).position.y).toBeCloseTo(0.5);
    expect(resolvePlacement(built,[],{float:true}).position.y).toBe(0);
    const p=resolvePlacement(object('b'),[object()],{}).position;expect(Math.hypot(p.x,p.z)).toBeGreaterThan(0.4);
    const edge=resolvePlacement(object(),[],{position:{x:100,y:3,z:-100}}).position;expect(edge).toEqual({x:3.8,y:3,z:-2.8});
    expect(()=>resolvePlacement(object(),[],{placement:{relativeTo:'missing'}})).toThrow('missing');
    const large={...object(),scale:40};const fitted=resolvePlacement(large,[],{});const bounds=objectBounds({...large,scale:fitted.scale,position:fitted.position});expect(bounds.min.x).toBeGreaterThanOrEqual(-4);expect(bounds.max.z).toBeLessThanOrEqual(3);expect(fitted.warnings[0]).toContain('Uniformly');
  });
});
describe('math sampling and motion',()=>{
  it('clips overflow and omits invalid domains without NaN vertices',()=>{
    for(const fn of ['linear','quadratic','cubic','exponential','logarithmic','sine','cosine','sqrt','abs'] as const){const r=samplePlot(PlotSchema.parse({fn,coefficients:{a:1,b:2},domain:{min:-2,max:5},samples:200}));expect(r.segments.flat().every(v=>Object.values(v).every(Number.isFinite))).toBe(true);}
    expect(samplePlot(PlotSchema.parse({fn:'exponential',coefficients:{b:1000},domain:{min:100,max:1000}})).range.max).toBe(1e6);
    expect(()=>samplePlot(PlotSchema.parse({fn:'logarithmic',domain:{min:-2,max:0}}))).toThrow('no valid');
    expect(()=>samplePlot(PlotSchema.parse({fn:'sine',domain:{min:2,max:1}}))).toThrow('domain');
  });
  it('is deterministic, loops paths and respects orbit/launch physics',()=>{
    const b={kind:'graze' as const,area:{center:{x:0,y:0,z:0},radius:1},speed:1};expect(sampleBehavior(b,3,'cow',{x:0,y:0,z:0})).toEqual(sampleBehavior(b,3,'cow',{x:0,y:0,z:0}));
    expect(sampleBehavior(b,3,'cow',{x:0,y:0,z:0}).clip).toBe('eat');
    expect(sampleBehavior({kind:'orbit',radius:2,period:4},1,'earth',{x:0,y:0,z:0}).position.x).toBeCloseTo(2);
    expect(sampleBehavior({kind:'follow-path',speed:1,path:[{x:0,y:0,z:0},{x:2,y:0,z:0}]},5,'a',{x:0,y:0,z:0}).position.x).toBeCloseTo(1);
    expect(behaviorYaw('hover',Math.PI/2,0)).toBe(Math.PI/2);expect(behaviorYaw('spin',1,2)).toBe(3);
    const v=launchVelocity(10,45,90);expect(v.x).toBeCloseTo(v.y);expect(v.z).toBeCloseTo(0);
    const frames={keyframes:[{t:0,scale:1,color:'#000000'},{t:2,scale:3,color:'#ffffff'}],loop:'pingpong' as const};expect(sampleKeyframes(frames,3).scale).toBe(2);expect(sampleKeyframes(frames,1).color).toBe('#808080');
  });
});
describe('library and reducer',()=>{
  it('searches manifest vocabulary and resolves semantic clips without topic-specific substitutions',()=>{
    setModelLibrary(library);expect(library).toHaveLength(1105);expect(searchModels(library,'cow')[0]!.key).toBe('animals-pack-cow');expect(searchModels(library,'horse')[0]!.key).toBe('animals-pack-horse');expect(searchModels(library,'bookshelf')[0]!.key).toContain('bookshelf');expect(resolveAnimation(['AnimalArmature|Eating','AnimalArmature|Gallop'],'eat')).toBe('AnimalArmature|Eating');expect(resolveAnimation(['AnimalArmature|Gallop'],'run')).toBe('AnimalArmature|Gallop');
  });
  it('builds, appends, highlights parts, persists, cancels reveals and removes parts',()=>{
    const c=new SceneController();let n=0;const run=(action:string,parameters:unknown)=>c.execute({version:1,commandId:`c-${++n}`,action,parameters});
    expect(run('BUILD_MODEL',{modelId:'dna',generator:helix,build:{mode:'sequential'}}).status).toBe('applied');
    expect(run('ADD_PARTS',{modelId:'dna',parts:[part]}).status).toBe('applied');
    expect(run('HIGHLIGHT_OBJECT',{targetId:'dna/atom'}).status).toBe('applied');expect(c.getSnapshot().objects[0]!.model!.parts.at(-1)!.highlighted).toBe(true);
    expect(run('ANIMATE',{targetId:'dna/atom',keyframes:[{t:0,scale:1},{t:1,scale:2}]}).status).toBe('applied');
    expect(run('SHOW_LABEL',{labelId:'atom-label',text:'atom',targetId:'dna/atom'}).status).toBe('applied');expect(run('SET_CAMERA_TARGET',{targetId:'dna/atom'}).status).toBe('applied');
    expect(SceneSnapshotSchema.parse(JSON.parse(JSON.stringify(c.getSnapshot())))).toEqual(JSON.parse(JSON.stringify(c.getSnapshot())));c.cancelPending();expect(c.getSnapshot().objects[0]!.model!.parts.every(p=>p.revealMs===0)).toBe(true);
    expect(run('REMOVE_PARTS',{modelId:'dna',partIds:['atom']}).status).toBe('applied');expect(c.getSnapshot().labels).toHaveLength(0);expect(c.describe().objects[0]).toMatchObject({size:expect.any(Object),position:expect.any(Object),yawDeg:0});c.dispose();
  });
  it('validates library keys, herd ids, physics and per-scene part budgets atomically',()=>{
    setModelLibrary(library);const c=new SceneController();let n=0;const run=(action:string,parameters:unknown)=>c.execute({version:1,commandId:`c-${++n}`,action,parameters});
    expect(run('SPAWN_MODEL',{objectId:'herd',modelKey:'animals-pack-cow',count:3}).affectedIds).toHaveLength(3);
    expect(run('SPAWN_MODEL',{objectId:'bad',modelKey:'unknown'}).error?.candidates).toHaveLength(5);
    expect(run('SET_BEHAVIOR',{targetId:'herd',behavior:{kind:'graze'}}).status).toBe('applied');
    expect(run('SPAWN_OBJECT',{objectId:'ball',assetId:'ball',physics:{body:'dynamic'},position:{x:0,y:2,z:0}}).status).toBe('applied');
    expect(run('LAUNCH',{targetId:'ball',speed:5,angleDeg:45}).status).toBe('applied');expect(run('APPLY_IMPULSE',{targetId:'ball',impulse:{x:1,y:2,z:0}}).status).toBe('applied');
    expect(run('SET_PHYSICS',{enabled:true,gravity:{x:0,y:-1.62,z:0}}).status).toBe('applied');
    expect(run('SET_ENVIRONMENT',{gravity:false}).status).toBe('applied');expect(c.getSnapshot().environment.physics?.gravity.y).toBe(0);
    for(let i=0;i<3;i++)expect(run('BUILD_MODEL',{modelId:`grid-${i}`,generator:{kind:'grid',rows:20,cols:20,spacing:0.1,shape:'sphere',size:{x:0.05,y:0.05,z:0.05}}}).status).toBe('applied');
    const before=c.getSnapshot();expect(run('BUILD_MODEL',{modelId:'overflow',generator:{kind:'grid',rows:20,cols:20,spacing:0.1,shape:'sphere',size:{x:0.05,y:0.05,z:0.05}}}).error?.message).toContain('1500');expect(c.getSnapshot()).toBe(before);c.dispose();
    expect(SceneSnapshotSchema.safeParse(createEmptyScene()).success).toBe(true);
  });
});
