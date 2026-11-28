import * as THREE from 'three';

/**
 * Spatial tracking abstraction. The visualization engine never talks to a specific AR SDK:
 * it reads a camera pose + projection from a TrackingProvider every frame, and places content
 * under a world-space Anchor that AI scene updates never touch.
 *
 * Capability levels (shown to the learner, never conflated):
 *  - 'world'       full 6DoF markerless world tracking (position + orientation, SLAM)
 *  - 'marker'      pose relative to a printed marker (not implemented in this build)
 *  - 'orientation' rotation-only 3DoF (gyroscope); NO positional tracking
 *  - 'overlay'     screen-space overlay; no tracking
 */
export type TrackingKind = 'world' | 'marker' | 'orientation' | 'overlay';
export type TrackingStatus = 'off' | 'starting' | 'initializing' | 'normal' | 'limited' | 'failed';

export interface CameraPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** Column-major 4x4 projection matching the displayed camera feed; null = provider gives none. */
  projection: Float32Array | number[] | null;
  status: TrackingStatus;
  reason?: string;
  /** Monotonic counter, bumps on each new pose. */
  frame: number;
}

export interface HitResult { position: THREE.Vector3; kind: string }

export interface TrackingProvider {
  readonly kind: TrackingKind;
  readonly label: string;
  /** True if the provider renders the camera feed itself (owns the camera). */
  readonly ownsCamera: boolean;
  /** True if the provider drives the render loop (calls onRender once per camera frame). */
  readonly drivesRenderLoop: boolean;
  start(opts: { canvas?: HTMLCanvasElement | null; onStatus: (s: TrackingStatus, detail?: string) => void }): Promise<void>;
  stop(): void;
  readonly pose: CameraPose;
  /** Screen coordinates normalised 0..1, (0,0) top-left. */
  hitTest(x: number, y: number): HitResult | null;
  recenter(): void;
  /** The live camera <video> (for vision snapshots) when the provider owns the camera. */
  getVideo(): HTMLVideoElement | null;
  /** One JPEG snapshot of the raw camera feed (no virtual content), or null. */
  captureFrame?(maxEdge?: number): Promise<string | null>;
  onRender: (() => void) | null;
}

export interface Anchor {
  position: THREE.Vector3;
  /** Rotation about world +Y (radians). */
  yaw: number;
  /** World units per scene unit. */
  scale: number;
  placedAt: number;
}

/** Ray through screen point vs horizontal plane y = planeY (used when the SDK has no hit). */
export function rayPlaneHit(pose: CameraPose, x: number, y: number, planeY: number, projection: THREE.Matrix4): THREE.Vector3 | null {
  const ndc = new THREE.Vector3(x * 2 - 1, -(y * 2 - 1), 0.5);
  const inv = projection.clone().invert();
  const dirCam = ndc.applyMatrix4(inv).normalize();
  const dir = dirCam.applyQuaternion(pose.quaternion).normalize();
  if (Math.abs(dir.y) < 1e-4) return null;
  const t = (planeY - pose.position.y) / dir.y;
  if (t <= 0 || t > 30) return null;
  return pose.position.clone().addScaledVector(dir, t);
}

/** iOS 13+ needs an explicit user-gesture permission for motion sensors. Call from a click handler. */
export async function requestMotionPermission(): Promise<'granted' | 'denied' | 'not-required'> {
  const D = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  const O = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (!D?.requestPermission && !O?.requestPermission) return 'not-required';
  try {
    const results = await Promise.all([D?.requestPermission?.() ?? 'granted', O?.requestPermission?.() ?? 'granted']);
    return results.every((r) => r === 'granted') ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export interface SpatialSupport { webxrAR: boolean; motionSensors: boolean; ios: boolean; secure: boolean }
export async function detectSpatialSupport(): Promise<SpatialSupport> {
  let webxrAR = false;
  try { webxrAR = !!(await (navigator as unknown as { xr?: { isSessionSupported(m: string): Promise<boolean> } }).xr?.isSessionSupported('immersive-ar')); } catch { webxrAR = false; }
  return { webxrAR, motionSensors: 'DeviceOrientationEvent' in window, ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), secure: window.isSecureContext };
}
