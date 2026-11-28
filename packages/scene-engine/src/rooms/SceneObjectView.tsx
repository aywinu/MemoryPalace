import { memo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { SceneObject } from '@memory-palace/shared';
import { AssetMesh } from '../primitives/AssetMesh';
import { getAsset } from '../registry/asset-registry';
import { damp, easeOutBack } from '../animations/easing';

/**
 * Renders one SceneObject and plays its animation. The snapshot holds the
 * *logical* state (position, animation id + nonce); everything time-based
 * (tweens, bounces, falling) lives here, in refs, never in React state.
 *
 * Note: 'fall' is a visual effect (simple kinematics to the floor); the
 * object's logical position in the snapshot does not change.
 */

const ring = new THREE.TorusGeometry(0.42, 0.03, 6, 24);
const GRAVITY = 9.8;

export const SceneObjectView = memo(function SceneObjectView({ object, gravity }: { object: SceneObject; gravity: boolean }) {
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const anim = useRef({ startedAt: -1, velocity: 0, offsetY: 0, landed: false, spawnStart: -1 });
  const asset = getAsset(object.assetId);

  // Restart the animation whenever the command layer bumps the nonce or changes the id.
  useEffect(() => {
    anim.current.startedAt = -1;
    anim.current.velocity = 0;
    anim.current.offsetY = 0;
    anim.current.landed = false;
  }, [object.animation, object.animationNonce, gravity]);

  useFrame(({ clock }, dt) => {
    const g = outer.current;
    const i = inner.current;
    if (!g || !i) return;
    const now = clock.elapsedTime;
    const a = anim.current;
    if (a.startedAt < 0) a.startedAt = now;
    if (a.spawnStart < 0) a.spawnStart = now;
    const t = now - a.startedAt;

    // Smooth movement toward the logical position (MOVE_OBJECT).
    const k = damp(4, dt);
    g.position.x += (object.position.x - g.position.x) * k;
    g.position.z += (object.position.z - g.position.z) * k;
    g.position.y += (object.position.y - g.position.y) * k;
    g.rotation.y += (object.rotationY - g.rotation.y) * k;

    // Spawn: staggered pop-in by order in group.
    // Stagger capped at 0.5 s so big groups never look "missing".
    const spawnDelay = Math.min(0.5, (object.orderInGroup ?? 0) * 0.04);
    const spawnT = (now - a.spawnStart - spawnDelay) / 0.45;
    let scale = object.scale * (spawnT <= 0 ? 0.0001 : spawnT >= 1 ? 1 : easeOutBack(spawnT));
    let offsetX = 0;
    let offsetY = 0;

    const active = object.animationLoop || t < 1.6;
    switch (object.animation) {
      case 'bounce':
        if (active) offsetY = Math.abs(Math.sin(t * 7 + (object.orderInGroup ?? 0) * 0.5)) * 0.35 * (object.animationLoop ? 1 : Math.max(0, 1 - t / 1.6));
        break;
      case 'spin':
        if (active) i.rotation.y += dt * 5;
        break;
      case 'pulse':
        if (active) scale *= 1 + Math.sin(t * 9) * 0.12;
        break;
      case 'shake':
        if (object.animationLoop || t < 0.7) offsetX = Math.sin(t * 45) * 0.06;
        break;
      case 'float':
        offsetY = Math.min(0.5, t * 0.4) + Math.sin(t * 2) * 0.12;
        i.rotation.z = Math.sin(t * 1.3) * 0.15;
        break;
      case 'fall': {
        if (!gravity) {
          offsetY = Math.min(0.5, t * 0.4) + Math.sin(t * 2) * 0.12;
          break;
        }
        // Kinematics: fall from the logical height to the floor, small bounces.
        if (!a.landed) {
          a.velocity += GRAVITY * dt;
          a.offsetY -= a.velocity * dt;
          const floorOffset = -object.position.y;
          if (a.offsetY <= floorOffset) {
            a.offsetY = floorOffset;
            a.velocity = -a.velocity * 0.45;
            if (Math.abs(a.velocity) < 0.6) a.landed = true;
          }
        }
        offsetY = a.offsetY;
        break;
      }
      default:
        break;
    }

    i.position.set(offsetX, offsetY, 0);
    i.scale.setScalar(Math.max(0.0001, scale));

    if (ringRef.current) {
      ringRef.current.visible = object.highlighted;
      if (object.highlighted) {
        const pulse = 1 + Math.sin(now * 5) * 0.08;
        ringRef.current.scale.setScalar(pulse * Math.max(0.6, object.scale * (asset.height > 0.8 ? 1.3 : 0.8)));
      }
    }
  });

  return (
    <group ref={outer} position={[object.position.x, object.position.y, object.position.z]} rotation={[0, object.rotationY, 0]}>
      <group ref={inner} scale={0.0001}>
        <AssetMesh assetId={object.assetId} color={object.color} highlighted={object.highlighted} highlightColor={object.highlightColor} />
      </group>
      <mesh ref={ringRef} geometry={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} visible={false}>
        <meshBasicMaterial color={object.highlightColor ?? '#ffe066'} />
      </mesh>
      {object.label && (
        <Html position={[0, asset.height * object.scale + 0.35, 0]} center zIndexRange={[15, 0]} wrapperClass="mp-html">
          <span className="mp-object-label">{object.label}</span>
        </Html>
      )}
    </group>
  );
});
