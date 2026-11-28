import { describe, expect, it } from 'vitest';
import { DiagramSchema } from '@memory-palace/shared';
import { diagramLayout, linkPoint, packetDropped, packetPhase, surfaceAnchor } from './geometry';

describe('endpoint geometry',()=>{
  it('attaches at box surfaces with a gap, in every axis and reversed direction',()=>{
    const bounds={min:{x:-1,y:-1,z:-1},max:{x:1,y:1,z:1}};
    for(const axis of ['x','y','z'] as const)for(const sign of [-1,1]){
      const to={x:0,y:0,z:0};to[axis]=sign*4;
      expect(surfaceAnchor(bounds,to)[axis]).toBeCloseTo(sign*1.06);
    }
    const a={x:2,y:3,z:4},b={x:-4,y:-2,z:0};
    expect(linkPoint(a,b,0,2,3)).toEqual(a);expect(linkPoint(a,b,1,2,3)).toEqual(b);
    expect(linkPoint(a,b,0.5,0,1).y).toBeCloseTo(-0.5);
    expect(surfaceAnchor(bounds,{x:0,y:0,z:0})).toEqual({x:0,y:0,z:0});
  });
});
describe('deterministic layouts',()=>{
  it.each(['star','ring','tree','grid','line','layered','force'] as const)('%s keeps 30 nodes separated',layout=>{
    const nodes=Array.from({length:30},(_,i)=>({id:`n-${i}`}));
    const d=DiagramSchema.parse({diagramId:'test',nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[Math.floor(i/2)]!.id,to:n.id})),layout});
    const positions=diagramLayout(d),p=Object.values(positions);expect(positions).toEqual(diagramLayout(d));
    for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)expect(Math.hypot(p[i]!.x-p[j]!.x,p[i]!.y-p[j]!.y,p[i]!.z-p[j]!.z)).toBeGreaterThan(1.05);
    if(layout==='star')expect(positions['n-0']).toEqual({x:0,y:0,z:0});
    if(layout==='tree'||layout==='layered')for(const e of d.edges)expect(positions[e.from]!.y).toBeGreaterThan(positions[e.to]!.y);
  });
  it('handles cycles and disconnected nodes without losing nodes',()=>{
    const d=DiagramSchema.parse({diagramId:'d',nodes:[{id:'a'},{id:'b'},{id:'c'}],edges:[{from:'a',to:'b'},{from:'b',to:'a'}],layout:'tree'});
    expect(Object.keys(diagramLayout(d)).sort()).toEqual(['a','b','c']);
  });
});
describe('repeatable delivery simulation',()=>{
  it('keeps both delivered and dropped packets at a nonzero rate',()=>{
    const drops=Array.from({length:20},(_,i)=>packetDropped(17,i,0.3));expect(drops).toContain(true);expect(drops).toContain(false);
    expect(drops).toEqual(Array.from({length:20},(_,i)=>packetDropped(17,i,0.3)));
    expect(packetDropped(3,1,0)).toBe(false);expect(packetDropped(3,1,1)).toBe(true);
  });
  it('loses unreliable packets; reliable packets retry after timeout and ACK backwards',()=>{
    expect(packetPhase(1.2,2,true,false).phase).toBe('drop');
    expect(packetPhase(2,2,true,false).phase).toBe('done');
    expect(packetPhase(2,2,true,true).phase).toBe('retry');
    expect(packetPhase(4,2,true,true).phase).toBe('ack');
    expect(packetPhase(4.5,2,true,true).progress).toBeLessThan(packetPhase(4,2,true,true).progress);
    expect(packetPhase(7,2,true,true).phase).toBe('done');
  });
});

import * as THREE from 'three';
import { createEmptyScene, SceneObjectSchema } from '@memory-palace/shared';
import { curveFor } from './live-endpoints';
it('links follow the committed live transform, including a moving physics parent',()=>{
  const scene=createEmptyScene();scene.objects.push(SceneObjectSchema.parse({id:'body',assetId:'box',position:{x:0,y:0,z:0}}));
  const root=new THREE.Scene(),physicsParent=new THREE.Group(),visual=new THREE.Group();visual.name='object:body';physicsParent.add(visual);root.add(physicsParent);
  const link={id:'edge',from:{targetId:'body'},to:{position:{x:5,y:0.2,z:0}},style:'arrow' as const};
  const first=curveFor(link,scene,root)!(0);physicsParent.position.x=2;
  const moved=curveFor(link,scene,root)!;expect(moved(0).x-first.x).toBeCloseTo(2);expect(moved(1)).toEqual(link.to.position);
});
