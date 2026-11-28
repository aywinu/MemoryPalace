import type { SceneSnapshot, Vec3 } from '@memory-palace/shared';
export type Constraint = NonNullable<SceneSnapshot['constraints']>[number];
interface JointFactory<T> {
  rope(length:number,a:Vec3,b:Vec3):T;
  spring(length:number,stiffness:number,damping:number,a:Vec3,b:Vec3):T;
  revolute(a:Vec3,b:Vec3,axis:Vec3):T;
}
/** Shared by renderer and Node solver tests; anchors are body-local metres. */
export function constraintData<T>(rapier:{JointData:JointFactory<T>},c:Constraint):T {
  const a=c.anchorA??{x:0,y:0,z:0},b=c.anchorB??{x:0,y:0,z:0};
  switch(c.kind){
    case 'rope':return rapier.JointData.rope(c.length??1,a,b);
    case 'spring':return rapier.JointData.spring(c.length??1,c.stiffness??40,c.damping??4,a,b);
    case 'hinge':return rapier.JointData.revolute(a,b,c.axis??{x:0,y:0,z:1});
  }
}
