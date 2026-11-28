import { useEffect, useMemo, useRef } from 'react';
import { advance, Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { SPECTATING } from '../spectator/sender';
import type { SceneState } from '@memory-palace/ar-engine';
import { LabelScaleCtx, SceneView, type SimClock } from '../SceneRenderer';
import { rayPlaneHit, type Anchor, type TrackingProvider } from './tracking';

/**
 * World-anchored rendering. The three.js camera is driven ONLY by the tracking provider's pose
 * (position + orientation + projection) every frame; the educational content lives under a world-space
 * anchor group. Scene edits re-render children of the anchor and never move the anchor itself.
 */

/** Generated scenes occupy roughly y ∈ [-3, 3] scene units; lifting by this puts their base on the surface. */
const CONTENT_LIFT = 2.9;

export interface SpatialControls {
  anchor: React.MutableRefObject<Anchor | null>;
  /** Extra user rotation about the anchor's vertical axis (radians) and live scale (world units per scene unit). */
  userYaw: React.MutableRefObject<number>;
  scale: React.MutableRefObject<number>;
  /** Last reticle hit (world), updated every frame while placing. */
  reticle: React.MutableRefObject<THREE.Vector3 | null>;
}

function PoseCamera({ provider }: { provider: TrackingProvider }) {
  const { camera, size } = useThree();
  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const p = provider.pose;
    cam.position.copy(p.position);
    cam.quaternion.copy(p.quaternion);
    if (p.projection) {
      cam.projectionMatrix.fromArray(p.projection as number[]);
    } else {
      cam.fov = size.width < size.height ? 62 : 45; cam.aspect = size.width / size.height; cam.near = 0.01; cam.far = 200;
      cam.updateProjectionMatrix();
    }
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld(true);
  }, -1000);
  return null;
}

/** Drives R3F from the tracking engine's camera loop so pose and feed are rendered in the same frame. */
function LoopBridge({ provider }: { provider: TrackingProvider }) {
  useEffect(() => {
    if (!provider.drivesRenderLoop) return;
    provider.onRender = () => advance(performance.now());
    return () => { provider.onRender = null; };
  }, [provider]);
  return null;
}

function Reticle({ provider, controls, active, worldPlaneY }: { provider: TrackingProvider; controls: SpatialControls; active: boolean; worldPlaneY: number | null }) {
  const ring = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const m = useMemo(() => new THREE.Matrix4(), []);
  useFrame(({ clock }) => {
    const g = ring.current; if (!g) return;
    if (!active || provider.pose.status === 'off' || provider.pose.status === 'failed' || provider.pose.status === 'starting') { g.visible = false; controls.reticle.current = null; return; }
    let hit = provider.hitTest(0.5, 0.5)?.position ?? null;
    if (!hit && worldPlaneY !== null) hit = rayPlaneHit(provider.pose, 0.5, 0.5, worldPlaneY, m.copy((camera as THREE.PerspectiveCamera).projectionMatrix));
    controls.reticle.current = hit;
    g.visible = !!hit;
    if (hit) { g.position.lerp(hit, g.position.distanceTo(hit) > 1 ? 1 : 0.35); g.scale.setScalar(1 + 0.06 * Math.sin(clock.elapsedTime * 4)); }
  });
  return (
    <group ref={ring} visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.09, 0.115, 48]} /><meshBasicMaterial color="#7fe4ff" transparent opacity={0.9} depthTest={false} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.02, 24]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthTest={false} /></mesh>
    </group>
  );
}

function AnchoredContent({ state, clock, controls, placing }: { state: SceneState; clock: SimClock; controls: SpatialControls; placing: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const group = g.current; if (!group) return;
    const a = controls.anchor.current;
    const pos = placing ? controls.reticle.current : a?.position ?? null;
    group.visible = !!pos && state.order.length > 0;
    if (!pos) return;
    group.position.copy(pos);
    group.rotation.set(0, (a?.yaw ?? 0) + controls.userYaw.current, 0);
    group.scale.setScalar(controls.scale.current);
  });
  return (
    <group ref={g} visible={false}>
      <group position={[0, CONTENT_LIFT, 0]}>
        <LabelScaleCtx.Provider value={9 * controls.scale.current}>
          <SceneView state={state} clock={clock} />
        </LabelScaleCtx.Provider>
      </group>
      {/* surface cue at the anchor: ring + soft contact shadow (scene units, scaled with the content) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[2.6, 2.7, 96]} />
        <meshBasicMaterial color="#7fe4ff" transparent opacity={placing ? 0.55 : 0.25} depthWrite={false} />
      </mesh>
      <ContactShadows position={[0, 0.01, 0]} opacity={0.45} scale={8} blur={2.4} far={6} resolution={256} color="#000000" />
    </group>
  );
}

function FpsMeter({ onFps }: { onFps: (f: number) => void }) {
  const f = useRef({ n: 0, t: performance.now() });
  useFrame(() => { f.current.n++; const now = performance.now(); if (now - f.current.t > 1000) { onFps(Math.round((f.current.n * 1000) / (now - f.current.t))); f.current = { n: 0, t: now }; } });
  return null;
}

export function SpatialCanvas({ provider, state, clock, controls, placing, onTap, onFps, worldPlaneY }: {
  provider: TrackingProvider; state: SceneState; clock: SimClock; controls: SpatialControls; placing: boolean;
  onTap: () => void; onFps: (f: number) => void; worldPlaneY: number | null;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const onTapRef = useRef(onTap); onTapRef.current = onTap;

  // Gestures: tap = place (while placing); 1-finger drag = turn the model; pinch / wheel = resize. Never moves the camera.
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const pts = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number }>();
    let pinch = 0;
    const down = (e: PointerEvent) => { el.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() }); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y); } };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 1 && controls.anchor.current) controls.userYaw.current += dx * 0.01;
      else if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a!.x - b!.x, a!.y - b!.y); if (pinch > 0) controls.scale.current = THREE.MathUtils.clamp(controls.scale.current * (d / pinch), 0.01, 1.5); pinch = d; }
    };
    const up = (e: PointerEvent) => {
      const p = pts.get(e.pointerId); pts.delete(e.pointerId);
      if (p && pts.size === 0 && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 10 && performance.now() - p.t0 < 400) onTapRef.current();
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); controls.scale.current = THREE.MathUtils.clamp(controls.scale.current * Math.exp(-e.deltaY * 0.001), 0.01, 1.5); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); };
  }, [controls]);

  return (
    <div ref={wrap} className="ar-canvas-wrap spatial">
      <Canvas
        frameloop={provider.drivesRenderLoop ? 'never' : 'always'}
        camera={{ manual: true, near: 0.01, far: 1000, position: [0, 1.4, 0] }}
        dpr={[1, 2]}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: SPECTATING }}
        onCreated={({ gl }) => { gl.setClearColor(0x000000, 0); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.outputColorSpace = THREE.SRGBColorSpace; }}
      >
        <LoopBridge provider={provider} />
        <PoseCamera provider={provider} />
        <hemisphereLight args={['#dff4ff', '#223347', 1.1]} />
        <directionalLight position={[3, 6, 2]} intensity={2.2} />
        <directionalLight position={[-4, 2, -3]} intensity={0.8} color="#7fb6ff" />
        <Reticle provider={provider} controls={controls} active={placing} worldPlaneY={worldPlaneY} />
        <AnchoredContent state={state} clock={clock} controls={controls} placing={placing} />
        <FpsMeter onFps={onFps} />
      </Canvas>
    </div>
  );
}
