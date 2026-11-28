import { describe, expect, it, vi } from 'vitest';
import { createEmptyScene, summarizeScene, type AgentToolRouter } from '@memory-palace/shared';
import { SceneController } from '@memory-palace/scene-engine/core';
import { handleToolCall } from './tools/tool-router';
import { TOOL_DEFINITIONS } from './tools/tool-definitions';
import { arrowsDemo, networkDiagramDemo, worldBuildingDemo } from './services/mock-round5-demos';
import { MockVoiceAgent } from './adapters/mock-voice-agent';
const context={location:{location:{view:'world' as const},label:'World'},world:{palaces:[]}};
describe('Round 5 tools and offline scripts',()=>{
  it('derives tools for all world and relation actions, preserving optional camera hosts',async()=>{
    for(const name of ['camera','customize_palace','delete_palace','delete_room','move_palace','decorate_world','set_time_of_day','arrow','connect','build_diagram','send_packet'])expect(TOOL_DEFINITIONS.some(t=>t.name===name)).toBe(true);
    const router:AgentToolRouter={navigate:vi.fn(),scene:vi.fn(),describeScene:()=>summarizeScene(createEmptyScene())},call={callId:'cam',name:'camera',arguments:'{"action":"zoom-in"}'};
    expect((await handleToolCall(router,call)).ok).toBe(false);
    router.camera=vi.fn(()=>({ok:true}));expect((await handleToolCall(router,call)).ok).toBe(true);expect(router.camera).toHaveBeenCalledWith({id:'cam',action:'zoom-in'});
    expect((await handleToolCall(router,{...call,arguments:'{"action":"unknown"}'})).ok).toBe(false);
  });
  it.each([arrowsDemo,networkDiagramDemo])('executes relational demos through validated tools',async demo=>{
    const scene=new SceneController(),router:AgentToolRouter={navigate:vi.fn(),scene:c=>scene.execute(c),describeScene:scene.describe,camera:()=>({ok:true})};
    for(const [i,step] of demo().entries())if(step.tool){const out=await handleToolCall(router,{callId:`demo-${i}`,name:step.tool.name,arguments:JSON.stringify(step.tool.args)});expect(out.ok,out.output).toBe(true);}
    expect(scene.getSnapshot().links!.length).toBeGreaterThan(0);scene.dispose();
  });
  it.each(['create a snowy biology island with a windmill','make physics volcanic','put dinosaurs on the history island','zoom in','show me from above','give me a tour','make it night','delete the biology palace','move physics left','give biology a windmill'])('recognizes %s',phrase=>{
    const plan=worldBuildingDemo(phrase,context);expect(plan?.some(s=>s.tool)).toBe(true);
    for(const step of plan??[])if(step.tool)expect(TOOL_DEFINITIONS.find(t=>t.name===step.tool!.name)?.argsSchema.safeParse(step.tool.args).success).toBe(true);
  });
  it('mock waits for a separate explicit confirmation utterance',async()=>{
    const navigate=vi.fn((c:Parameters<AgentToolRouter['navigate']>[0])=>({commandId:c.commandId,action:c.action,ok:'confirm'in c.parameters&&c.parameters.confirm,location:context.location,...('confirm'in c.parameters&&!c.parameters.confirm?{error:{code:'CONFIRMATION_REQUIRED' as const,message:'Delete Biology? Ask the learner first.'}}:{})}));
    const router:AgentToolRouter={navigate,scene:vi.fn(),describeScene:()=>summarizeScene(createEmptyScene())},agent=new MockVoiceAgent({router,getContext:()=>context,pacing:0});
    await agent.sendText('delete the biology palace');expect(navigate).toHaveBeenCalledTimes(1);expect(navigate.mock.calls[0]![0].parameters).toEqual({target:'biology',confirm:false});
    await agent.sendText('yes');expect(navigate.mock.calls[1]![0].parameters).toEqual({target:'biology',confirm:true});await agent.disconnect();
  });
});
