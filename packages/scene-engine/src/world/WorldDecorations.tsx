import { useEffect, useMemo, useState } from 'react';
import { createEmptyScene, SceneObjectSchema, type PalaceState } from '@memory-palace/shared';
import { getModelLibrary, loadModelLibrary } from '../library/model-library';
import { CreativeSceneLayer } from '../rooms/CreativeSceneLayer';
import { hashString, seededRandom } from '../palaces/themes';
import { ISLAND_TOP_Y } from './palace-position';

export function WorldDecorations({palace,low}:{palace:PalaceState;low:boolean}){
  const [library,setLibrary]=useState(getModelLibrary);
  useEffect(()=>{let active=true;if(palace.decorations?.some(d=>d.modelKey))void loadModelLibrary().then(l=>{if(active)setLibrary(l);}).catch(()=>{});return()=>{active=false;};},[palace.decorations]);
  const scene=useMemo(()=>{
    const scene=createEmptyScene(),random=seededRandom(hashString(palace.id));let order=0;
    for(const item of palace.decorations??[])for(let i=0;i<item.count;i++){
      const index=order++,angle=item.placement==='random'?random()*Math.PI*2:index*2.399963,
        radius=item.placement==='edge'?3.6:2.6+(index%3)*0.3;
      const position={x:Math.cos(angle)*radius,y:0,z:item.placement==='front'?2.3+random()*0.7:item.placement==='behind'?-2.3-random()*0.7:Math.sin(angle)*radius};
      const entry=library.find(e=>e.key===item.modelKey);
      const object=SceneObjectSchema.parse({id:`decor-${hashString(palace.id)}-${index}`,assetId:item.assetId??'cube',position,scale:item.assetId?0.65:1,animation:'none',...(entry?{library:{key:entry.key,path:entry.path,rawSize:entry.rawSize,height:0.8,animations:entry.animations}}:{}),...(item.modelKey&&!entry?{label:'Model unavailable'}:{}),...(item.behavior?{behavior:{...item.behavior,area:item.behavior.area??{center:position,radius:0.45}}}:{})});
      scene.objects.push(object.library||object.behavior?object:{...object,behavior:{kind:'idle'}});
    }
    return scene;
  },[palace.id,palace.decorations,library]);
  return <group position={[0,ISLAND_TOP_Y,0]}><CreativeSceneLayer scene={scene} low={low}/></group>;
}
