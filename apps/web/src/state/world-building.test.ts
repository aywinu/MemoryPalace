import { describe, expect, it, vi } from 'vitest';
import { createEmptyScene, createSeedWorld, WorldStateSchema } from '@memory-palace/shared';
import { executeNavigation, type AppState } from './navigation';
import { AppStore } from './app-store';
const now='2026-11-28T00:00:00.000Z',deps={now:()=>now,captureScene:createEmptyScene};
const start=():AppState=>({world:createSeedWorld(now),location:{view:'world'}});
const run=(s:AppState,action:string,parameters:unknown)=>executeNavigation(s,{version:1,commandId:action,action,parameters},deps);
describe('world building',()=>{
  it('creates and merges appearance, moves islands, persists time and bounds decorations',()=>{
    let out=run(start(),'CREATE_PALACE',{name:'Biology',appearance:{islandStyle:'snow',landmark:'windmill'}});expect(out.result.ok).toBe(true);
    out=run(out.state,'CUSTOMIZE_PALACE',{appearance:{team:'red'}});const id=out.state.world.palaces.at(-1)!.id;
    expect(out.state.world.palaces.at(-1)!.appearance).toEqual({islandStyle:'snow',landmark:'windmill',team:'red'});
    out=run(out.state,'MOVE_PALACE',{target:id,direction:'left'});expect(out.state.world.palaces.at(-1)!.positionOffset?.x).toBe(-3);
    out=run(out.state,'MOVE_PALACE',{target:id,toSlot:0});expect(new Set(out.state.world.palaces.map(p=>p.islandIndex)).size).toBe(out.state.world.palaces.length);
    out=run(out.state,'DECORATE_WORLD',{items:[{assetId:'tree',count:40}]});expect(out.result.ok).toBe(true);
    expect(run(out.state,'DECORATE_WORLD',{items:[{assetId:'tree'}]}).result.ok).toBe(false);
    out=run(out.state,'SET_TIME_OF_DAY',{preset:'night'});expect(WorldStateSchema.parse(out.state.world).timeOfDay).toBe('night');
    expect(WorldStateSchema.parse(start().world).timeOfDay).toBeUndefined();
  });
  it('requires an initial request and matching second confirmation; deletes active room safely',()=>{
    // A direct confirm=true with nothing pending only ASKS (never deletes) and records the pending target.
    const initial=start();const asked=run(initial,'DELETE_PALACE',{target:'Physics',confirm:true});
    expect(asked.result.ok).toBe(true);expect((asked.result.data as {confirmationRequired?:boolean}).confirmationRequired).toBe(true);expect(asked.state.world).toBe(initial.world);
    let out=run(initial,'DELETE_PALACE',{target:'Physics',confirm:false});expect(out.state.world).toBe(initial.world);
    // Confirming a different target does not delete it; it just asks about that one instead.
    const other=run(out.state,'DELETE_PALACE',{target:'Mathematics',confirm:true});expect(other.state.world.palaces).toHaveLength(3);
    out=run(out.state,'DELETE_PALACE',{target:'Physics',confirm:true});expect(out.result.ok).toBe(true);expect(out.state.world.palaces.some(p=>p.id==='palace-physics')).toBe(false);
    // The learner's later "yes" after a direct confirm=true now works (it used to fail forever).
    const later=run(asked.state,'DELETE_PALACE',{target:'Physics',confirm:true});expect(later.state.world.palaces.some(p=>p.id==='palace-physics')).toBe(false);
    let room=run(start(),'SELECT_ROOM',{target:'Gravity'}).state;
    room=run(room,'DELETE_ROOM',{target:'Gravity',confirm:false}).state;
    out=run(room,'DELETE_ROOM',{target:'Gravity',confirm:true});expect(out.result.ok).toBe(true);expect(out.state.location.view).toBe('palace');
  });
  it('camera events notify subscribers without changing or saving world state',()=>{
    const world=start().world,saveWorld=vi.fn(async()=>{}),store=new AppStore({initialWorld:world,captureScene:createEmptyScene,repository:{loadWorld:async()=>world,saveWorld,reset:async()=>world,listPalaces:async()=>world.palaces,createPalace:async p=>p,updatePalace:vi.fn(),deletePalace:vi.fn(),listRooms:vi.fn(),createRoom:vi.fn(),updateRoom:vi.fn(),saveRoomScene:vi.fn()}}),listener=vi.fn();store.subscribe(listener);
    const before=store.getState();expect(store.requestCamera({id:'one',action:'zoom-in'})).toEqual({ok:true});expect(store.getState()).toBe(before);expect(listener).toHaveBeenCalledOnce();expect(saveWorld).not.toHaveBeenCalled();expect(store.getCameraRequest()?.id).toBe('one');
    expect(store.requestCamera({id:'bad',action:'look-at',target:'unknown place'}).ok).toBe(false);
  });
});
