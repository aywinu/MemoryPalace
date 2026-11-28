import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Plot } from '@memory-palace/shared';
import { samplePlot } from '../primitives/plot';
import { AssetMesh } from '../primitives/AssetMesh';
export function PlotView({plot,low}:{plot:Plot;low:boolean}){
  const elapsed=useRef(0);
  const sampled=useMemo(()=>samplePlot(plot),[plot]);
  const curves=useMemo(()=>sampled.segments.map(points=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p.x,p.y,p.z)),false,'centripetal'),Math.max(2,points.length*2),plot.thickness??0.025,low?5:12,false)),[sampled,plot.thickness,low]);
  useEffect(()=>()=>curves.forEach(g=>g.dispose()),[curves]);
  useFrame((_,dt)=>{elapsed.current+=dt;for(const g of curves){const count=g.index?.count??0;g.setDrawRange(0,Math.floor(count*(plot.animateDraw?Math.min(1,elapsed.current/2.5):1)/3)*3);}});
  return <group>{plot.axes&&<group position={[sampled.origin.x,sampled.origin.y,-0.04]} scale={[(plot.size?.width??3.5)/2,(plot.size?.height??2.5)/2,1]}><AssetMesh assetId="graph-axes" color="#9ab8cf" low={low}/></group>}{curves.map((g,i)=><mesh key={i} geometry={g}><meshStandardMaterial color={plot.color??'#41dfbf'} emissive={plot.color??'#41dfbf'} emissiveIntensity={0.35} roughness={0.25}/></mesh>)}</group>;
}
