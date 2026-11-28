import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CameraGoal } from './camera-goals';
import { CAMERA_TIMINGS, flightDuration, flightLift, reducedMotion, sampleFlight, smoothStep } from './camera-director';

interface ControlsLike {
  target: THREE.Vector3; enabled: boolean; update(): void;
  addEventListener(type: 'start' | 'end', listener: () => void): void;
  removeEventListener(type: 'start' | 'end', listener: () => void): void;
}
export type CameraPhase = 'settled' | 'door-in' | 'door-out';
export function CameraRig({ goalKey, goal, enabled, phase = 'settled', intro = true, requestId }: { goalKey: string; goal: CameraGoal; enabled: boolean; phase?: CameraPhase; intro?: boolean; requestId?: string | undefined }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as unknown as ControlsLike | null;
  const gl = useThree((state) => state.gl);
  const goalRef = useRef(goal); goalRef.current = goal;
  const first = useRef(true), lastKey = useRef('');
  const state = useRef({ flying: true, elapsed: 0, duration: 1.8, lift: 0, fromFov: 45, lastInput: performance.now(), dragging: false, reduced: false, establishing: false });
  const scratch = useMemo(() => ({ start: new THREE.Vector3(), target: new THREE.Vector3(), end: new THREE.Vector3(), focus: new THREE.Vector3(), point: new THREE.Vector3(), look: new THREE.Vector3(), idleOffset: new THREE.Vector3() }), []);
  useEffect(() => {
    if (!controls) return;
    const s = state.current, g = goalRef.current;
    s.reduced = reducedMotion();
    const isIntro = first.current && intro && goalKey === 'world';
    const room = goalKey.startsWith('room:');
    const leavingRoom = lastKey.current.startsWith('room:') && !room;
    if (isIntro && !s.reduced) camera.position.set(g.position.x - 17, g.position.y + 12, g.position.z + 12);
    if (room && phase === 'settled' && lastKey.current !== goalKey) { camera.position.copy(g.position).add(scratch.point.set(0.9, 0.45, 1.7)); controls.target.copy(g.target); }
    if (leavingRoom && phase === 'settled' && g.doorway) { camera.position.copy(g.doorway); controls.target.copy(g.target); }
    scratch.start.copy(camera.position); scratch.target.copy(controls.target);
    scratch.end.copy(g.position); scratch.focus.copy(g.target);
    s.lift = phase === 'settled' && !room ? flightLift(scratch.start, scratch.end) : 0;
    s.duration = flightDuration(isIntro ? 'intro' : phase !== 'settled' ? 'door' : room ? 'reveal' : 'flight', s.reduced);
    s.fromFov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 45;
    s.establishing = isIntro;
    s.elapsed = 0; s.flying = true; s.lastInput = performance.now();
    first.current = false; lastKey.current = goalKey;
  }, [goalKey, phase, camera, controls, intro, scratch, goal.position.x, goal.position.y, goal.position.z, goal.target.x, goal.target.y, goal.target.z]);
  useEffect(() => {
    const input = () => { if (state.current.flying && state.current.establishing) { camera.position.copy(scratch.end); controls?.target.copy(scratch.focus); camera.lookAt(scratch.focus); } state.current.establishing = false; state.current.flying = false; state.current.lastInput = performance.now(); if (camera instanceof THREE.PerspectiveCamera) { camera.fov = goalRef.current.fov ?? 45; camera.updateProjectionMatrix(); } };
    const start = () => { input(); state.current.dragging = true; };
    const end = () => { state.current.dragging = false; state.current.lastInput = performance.now(); };
    controls?.addEventListener('start', start); controls?.addEventListener('end', end);
    // Capture across the page: label taps and touch/pen input also skip the intro.
    window.addEventListener('pointerdown', input, true); window.addEventListener('wheel', input, { passive: true }); window.addEventListener('keydown', input);
    gl.domElement.addEventListener('pointermove', input, { passive: true });
    return () => { controls?.removeEventListener('start', start); controls?.removeEventListener('end', end); window.removeEventListener('pointerdown', input, true); window.removeEventListener('wheel', input); window.removeEventListener('keydown', input); gl.domElement.removeEventListener('pointermove', input); };
  }, [controls, camera, gl, scratch]);
  useEffect(() => { if (requestId) { state.current.flying = false; state.current.lastInput = performance.now(); } }, [requestId, goalKey, phase]);
  useFrame((_, dt) => {
    if (!enabled || !controls) return;
    const s = state.current;
    if (s.flying) {
      s.elapsed += dt;
      const t = Math.min(1, s.elapsed / s.duration);
      sampleFlight(scratch.start, scratch.end, t, s.lift, camera.position);
      // Separate focus clock gives a subtle look ahead during travel.
      sampleFlight(scratch.target, scratch.focus, Math.min(1, t * 1.15), 0, controls.target);
      if (camera instanceof THREE.PerspectiveCamera) { camera.fov = THREE.MathUtils.lerp(s.fromFov, goalRef.current.fov ?? 45, smoothStep(t)); camera.updateProjectionMatrix(); }
      camera.lookAt(controls.target);
      if (t >= 1) s.flying = false;
    } else if (goalKey === 'world' && !s.reduced && !s.dragging && performance.now() - s.lastInput > CAMERA_TIMINGS.idleAfter * 1000) {
      scratch.idleOffset.copy(camera.position).sub(controls.target);
      const a = dt * 0.009, x = scratch.idleOffset.x, z = scratch.idleOffset.z;
      scratch.idleOffset.x = x * Math.cos(a) + z * Math.sin(a);
      scratch.idleOffset.z = z * Math.cos(a) - x * Math.sin(a);
      camera.position.copy(controls.target).add(scratch.idleOffset); controls.update();
    }
  });
  return null;
}
