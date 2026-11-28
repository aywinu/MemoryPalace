import { beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import type { useRapier } from '@react-three/rapier';
// Resolve the exact Rapier version used by R3F, not a separate transitive version.
const require = createRequire(import.meta.url);
const RAPIER = createRequire(require.resolve('@react-three/rapier'))('@dimforge/rapier3d-compat') as ReturnType<typeof useRapier>['rapier'];
import { constraintData } from './physics';
import { launchVelocity } from './kinematics';
beforeAll(async()=>{await RAPIER.init();});
describe('real Rapier teaching physics (offline WASM)',()=>{
  it('uses Earth/Moon gravity and zero-g, with a fixed time step',()=>{
    function flight(gravity:number){const world=new RAPIER.World({x:0,y:gravity,z:0});world.timestep=1/60;const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,3,0));world.createCollider(RAPIER.ColliderDesc.ball(0.1).setMass(1),body);body.setLinvel(launchVelocity(5,45),true);for(let i=0;i<60;i++)world.step();const p={...body.translation()};world.free();return p;}
    const earth=flight(-9.81),moon=flight(-1.62),zero=flight(0);expect(moon.y).toBeGreaterThan(earth.y+3);expect(zero.y).toBeGreaterThan(moon.y);expect(earth.x).toBeCloseTo(zero.x,3);
  });
  it('applies impulses and enforces an actual rope joint',()=>{
    const world=new RAPIER.World({x:0,y:-9.81,z:0});world.timestep=1/60;
    const pivot=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,3,0));
    const bob=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(1,1.27,0));world.createCollider(RAPIER.ColliderDesc.ball(0.15).setMass(2),bob);
    world.createImpulseJoint(constraintData(RAPIER,{kind:'rope',a:'pivot',b:'bob',length:2}),pivot,bob,true);
    bob.applyImpulse({x:0,y:0,z:2},true);expect(bob.linvel().z).toBeCloseTo(1);
    for(let i=0;i<180;i++)world.step();const p=bob.translation();expect(Math.hypot(p.x,p.y-3,p.z)).toBeLessThan(2.05);expect(Number.isFinite(p.y)).toBe(true);world.free();
  });
  it.each(['spring','hinge'] as const)('constructs a valid %s joint',kind=>{
    const world=new RAPIER.World({x:0,y:0,z:0});const a=world.createRigidBody(RAPIER.RigidBodyDesc.fixed());const b=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,1,0));world.createCollider(RAPIER.ColliderDesc.ball(0.1),b);const joint=world.createImpulseJoint(constraintData(RAPIER,{kind,a:'a',b:'b',length:1}),a,b,true);world.step();expect(joint.isValid()).toBe(true);world.free();
  });
});
