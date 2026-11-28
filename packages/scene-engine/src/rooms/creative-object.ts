import type { SceneObject } from '@memory-palace/shared';
export function isCreativeObject(o:SceneObject):boolean{return !!(o.model||o.library||o.plot||o.behavior||o.track||o.physics);}
