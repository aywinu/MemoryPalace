import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createEmptyScene, summarizeScene, type AgentToolRouter } from '@memory-palace/shared';
import { SceneController, setModelLibrary, type LibraryEntry } from '@memory-palace/scene-engine/core';
import { buildResponsesFunctionTools } from './tools/tool-definitions';
import { handleToolCall } from './tools/tool-router';
import { creativeDemo } from './services/mock-creative-demos';
describe('Round 4 function tools',()=>{
  it('generates compact JSON schemas with local resolvable refs',()=>{
    const tools=buildResponsesFunctionTools();
    const bytes=Buffer.byteLength(JSON.stringify(tools));console.log(`Round 4 tool JSON: ${bytes} bytes (${tools.length} tools)`);
    for(const name of ['build_model','add_parts','remove_parts','plot_function','spawn_model','search_models','set_behavior','animate','set_physics','apply_impulse','launch','add_constraint'])expect(tools.some(t=>t.name===name)).toBe(true);
    for(const tool of tools){expect(tool.parameters.type).toBe('object');const walk=(node:unknown)=>{if(!node||typeof node!=='object')return;const o=node as Record<string,unknown>;if(o.$ref){const ref=o.$ref as string;expect(ref.startsWith('#/')).toBe(true);let target:unknown=tool.parameters;for(const key of ref.slice(2).split('/'))target=(target as Record<string,unknown>)[key];expect(target).toBeDefined();}expect(o).not.toHaveProperty('oneOf');Object.values(o).forEach(walk);};walk(tool.parameters);}
    // Round 5 adds eleven tools and appearance/relational contracts; retain a bounded wire budget.
    expect(bytes).toBeLessThan(36000);
  });
  it('validates search arguments and preserves hosts without searchModels',async()=>{
    const router:AgentToolRouter={navigate:vi.fn(),scene:vi.fn(),describeScene:()=>summarizeScene(createEmptyScene())};
    const call={callId:'search',name:'search_models',arguments:JSON.stringify({query:'vaca',limit:5})};
    expect((await handleToolCall(router,call)).ok).toBe(false);
    router.searchModels=vi.fn(()=>[]);expect((await handleToolCall(router,call)).ok).toBe(true);
    expect((await handleToolCall(router,{...call,arguments:'{"query":"vaca","limit":11}'})).ok).toBe(false);
  });
  it.each(['explain DNA','what is a genome?','show me exponential growth','build a water molecule','show me cows','show me a farm','dinosaurs','projectile motion','on the moon','pendulum','solar system'])('runs the %s scripted demo through real schemas and reducer',async phrase=>{
    vi.useFakeTimers();
    try {
      setModelLibrary((JSON.parse(readFileSync(new URL('../../../apps/web/public/assets/model-library.json',import.meta.url),'utf8')) as {models:LibraryEntry[]}).models);
      const scene=new SceneController();const router:AgentToolRouter={navigate:vi.fn(),scene:c=>scene.execute(c),describeScene:()=>scene.describe()};
      const steps=creativeDemo(phrase)!;expect(steps.length).toBeGreaterThan(1);
      for(const [i,step] of steps.entries())if(step.tool){const out=await handleToolCall(router,{callId:`demo-${i}`,name:step.tool.name,arguments:JSON.stringify(step.tool.args)});expect(out.ok,JSON.stringify(out.result)).toBe(true);}
      vi.runAllTimers();expect(scene.getSnapshot().objects.length).toBeGreaterThan(0);scene.dispose();
    } finally {vi.useRealTimers();}
  });
});
