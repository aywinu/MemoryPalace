import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { SPECTATING } from './spectator/sender';
import type { SceneState } from '@memory-palace/ar-engine';
import { SceneView, type SimClock } from './SceneRenderer';

/** Transparent WebGL layer above the camera <video>. Camera-overlay AR (screen-space): objects float in
 *  front of the live feed; they are NOT world-anchored to physical surfaces. */

interface Gesture { yaw: number; pitch: number; scale: number; panX: number; panY: number }

function Rig({ state, clock, gesture, onFps }: { state: SceneState; clock: SimClock; gesture: React.MutableRefObject<Gesture>; onFps: (fps: number) => void }) {
  const root = useRef<THREE.Group>(null);
  const cur = useRef({ yaw: 0, pitch: 0, scale: 1, panX: 0, panY: 0, zoom: 1, tx: 0, ty: 0, tz: 0 });
  const frames = useRef({ n: 0, t: performance.now() });
  const { camera, size } = useThree();
  // Fit: keep the scene a comfortable size in both portrait and landscape.
  const aspect = size.width / size.height;
  const fit = aspect < 1 ? Math.max(0.55, aspect * 1.05) : 1;
  useFrame((_, dt) => {
    const g = gesture.current, c = cur.current, k = 1 - Math.pow(0.0008, dt);
    c.yaw += (g.yaw - c.yaw) * k; c.pitch += (g.pitch - c.pitch) * k; c.scale += (g.scale - c.scale) * k; c.panX += (g.panX - c.panX) * k; c.panY += (g.panY - c.panY) * k;
    c.zoom += (state.camera.zoom - c.zoom) * k;
    c.tx += (state.camera.target[0] - c.tx) * k; c.ty += (state.camera.target[1] - c.ty) * k; c.tz += (state.camera.target[2] - c.tz) * k;
    const r = root.current; if (r) {
      const s = c.scale * c.zoom * fit;
      r.rotation.set(c.pitch, c.yaw, 0, 'YXZ');
      r.scale.setScalar(s);
      // focus target comes to the middle of the view (rotated, scaled)
      const t = new THREE.Vector3(c.tx, c.ty, c.tz).applyEuler(r.rotation).multiplyScalar(s);
      r.position.set(c.panX - t.x, c.panY + 0.4 - t.y, -t.z);
    }
    (camera as THREE.PerspectiveCamera).lookAt(0, 0, 0);
    frames.current.n++;
    const now = performance.now();
    if (now - frames.current.t > 1000) { onFps(Math.round((frames.current.n * 1000) / (now - frames.current.t))); frames.current = { n: 0, t: now }; }
  });
  return (
    <>
      <group ref={root}>
        <SceneView state={state} clock={clock} />
      </group>
      {state.order.length > 0 && <HoloBase />}
    </>
  );
}

/** Soft holographic ground cue: a faint ring + contact shadow under the floating model. */
function HoloBase() {
  return (
    <group position={[0, -2.9, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.6, 2.66, 96]} />
        <meshBasicMaterial color="#7fe4ff" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.4, 3.43, 96]} />
        <meshBasicMaterial color="#7fe4ff" transparent opacity={0.09} depthWrite={false} />
      </mesh>
      <ContactShadows position={[0, 0.01, 0]} opacity={0.35} scale={9} blur={2.6} far={5} resolution={256} color="#02121c" />
    </group>
  );
}

export function ARCanvas({ state, clock, onFps }: { state: SceneState; clock: SimClock; onFps: (fps: number) => void }) {
  const gesture = useRef<Gesture>({ yaw: 0.25, pitch: 0.12, scale: 1, panX: 0, panY: 0 });
  const wrap = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef({ dist: 0, mx: 0, my: 0 });

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const g = gesture.current;
    const info = () => { const p = [...pointers.current.values()]; return p.length >= 2 ? { dist: Math.hypot(p[0]!.x - p[1]!.x, p[0]!.y - p[1]!.y), mx: (p[0]!.x + p[1]!.x) / 2, my: (p[0]!.y + p[1]!.y) / 2 } : null; };
    const down = (e: PointerEvent) => { el.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); const i = info(); if (i) last.current = i; };
    const move = (e: PointerEvent) => {
      const p = pointers.current.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.current.size === 1) { g.yaw += dx * 0.008; g.pitch = Math.max(-1.2, Math.min(1.2, g.pitch + dy * 0.006)); }
      else {
        const i = info(); if (!i) return;
        if (last.current.dist > 0) g.scale = Math.max(0.25, Math.min(4, g.scale * (i.dist / last.current.dist)));
        g.panX += (i.mx - last.current.mx) * 0.012; g.panY -= (i.my - last.current.my) * 0.012;
        last.current = i;
      }
    };
    const up = (e: PointerEvent) => { pointers.current.delete(e.pointerId); const i = info(); if (i) last.current = i; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); g.scale = Math.max(0.25, Math.min(4, g.scale * Math.exp(-e.deltaY * 0.0012))); };
    const dbl = () => { Object.assign(g, { yaw: 0.25, pitch: 0.12, scale: 1, panX: 0, panY: 0 }); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('dblclick', dbl);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); el.removeEventListener('dblclick', dbl); };
  }, []);

  const camera = useMemo(() => ({ position: [0, 1.2, 11] as [number, number, number], fov: 42, near: 0.1, far: 100 }), []);
  return (
    <div ref={wrap} className="ar-canvas-wrap">
      <Canvas camera={camera} dpr={[1, 2]} gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: SPECTATING }} onCreated={({ gl }) => { gl.setClearColor(0x000000, 0); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.outputColorSpace = THREE.SRGBColorSpace; }}>
        <hemisphereLight args={['#dff4ff', '#223347', 1.1]} />
        <directionalLight position={[5, 8, 6]} intensity={2.2} />
        <directionalLight position={[-6, 2, -4]} intensity={0.9} color="#7fb6ff" />
        <pointLight position={[0, 2, 5]} intensity={18} color="#bfe9ff" distance={30} />
        <Rig state={state} clock={clock} gesture={gesture} onFps={onFps} />
      </Canvas>
    </div>
  );
}
