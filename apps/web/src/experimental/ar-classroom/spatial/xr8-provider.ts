import * as THREE from 'three';
import { spectatorHook } from '../spectator/sender';
import type { CameraPose, HitResult, TrackingProvider, TrackingStatus } from './tracking';

/**
 * Markerless 6DoF world tracking via the 8th Wall Engine binary (SLAM, runs fully on-device in the browser).
 * The engine owns the back camera and draws the feed into its own WebGL canvas (GlTextureRenderer).
 * A custom pipeline module copies the tracked camera pose + intrinsics into `pose` every camera frame
 * and calls onRender so our transparent three.js layer renders in lock-step with the feed.
 *
 * Engine: @8thwall/engine-binary (XR Engine License, © Niantic Spatial, Inc.), served locally from /vendor/8thwall/.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type XR8T = any;
declare global { interface Window { XR8?: XR8T } }

const SCRIPT_ID = 'xr8-engine-script';
export const XR8_BASE = '/vendor/8thwall';
/** Camera height used as the responsive-scale origin: world units ≈ metres if the phone is held ~1.4 m above the floor. */
export const EYE_HEIGHT = 1.4;

export function loadXr8(timeoutMs = 45000): Promise<XR8T> {
  if (window.XR8) return Promise.resolve(window.XR8);
  return new Promise((resolve, reject) => {
    const done = () => (window.XR8 ? resolve(window.XR8) : reject(new Error('XR8 failed to initialise')));
    window.addEventListener('xrloaded', done, { once: true });
    const timer = setTimeout(() => reject(new Error('Timed out loading the 8th Wall engine')), timeoutMs);
    window.addEventListener('xrloaded', () => clearTimeout(timer), { once: true });
    if (!document.getElementById(SCRIPT_ID)) {
      const s = document.createElement('script');
      s.id = SCRIPT_ID;
      s.src = `${XR8_BASE}/xr.js`;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.setAttribute('data-preload-chunks', 'slam');
      s.onerror = () => { clearTimeout(timer); reject(new Error('Could not download the 8th Wall engine')); };
      document.head.appendChild(s);
    }
  });
}

export class Xr8WorldProvider implements TrackingProvider {
  readonly kind = 'world' as const;
  readonly label = 'World tracking (6DoF, 8th Wall SLAM)';
  readonly ownsCamera = true;
  readonly drivesRenderLoop = true;
  readonly pose: CameraPose = { position: new THREE.Vector3(0, EYE_HEIGHT, 0), quaternion: new THREE.Quaternion(), projection: null, status: 'off', frame: 0 };
  onRender: (() => void) | null = null;
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private onStatus: (s: TrackingStatus, d?: string) => void = () => undefined;
  private running = false;
  private resizeHandler = () => this.sizeCanvas();
  private pendingCapture: { maxEdge: number; resolve: (v: string | null) => void }[] = [];
  readonly cameraStatuses: string[] = [];

  constructor(private readonly opts: { allowAnyDevice?: boolean } = {}) {}

  private setStatus(s: TrackingStatus, d?: string) { this.pose.status = s; this.pose.reason = d; this.onStatus(s, d); }

  private sizeCanvas() {
    const c = this.canvas; if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  }

  private updateProjection() {
    const XR8 = window.XR8, c = this.canvas; if (!XR8 || !c) return;
    XR8.XrController.updateCameraProjectionMatrix({
      cam: { pixelRectWidth: c.width, pixelRectHeight: c.height, nearClipPlane: 0.01, farClipPlane: 1000 },
      origin: { x: 0, y: EYE_HEIGHT, z: 0 },
      facing: { w: 1, x: 0, y: 0, z: 0 },
    });
  }

  async start({ canvas, onStatus }: { canvas?: HTMLCanvasElement | null; onStatus: (s: TrackingStatus, d?: string) => void }) {
    if (!canvas) throw new Error('World tracking needs a canvas');
    this.canvas = canvas; this.onStatus = onStatus;
    this.setStatus('starting', 'Loading the on-device tracking engine…');
    const XR8 = await loadXr8();
    if (!this.opts.allowAnyDevice && !XR8.XrDevice.isDeviceBrowserCompatible({ allowedDevices: XR8.XrConfig.device().MOBILE })) {
      const reasons = (XR8.XrDevice.incompatibleReasons?.() ?? []).join(', ');
      this.setStatus('failed', `This device/browser is not supported for world tracking${reasons ? ` (${reasons})` : ''}.`);
      throw new Error(this.pose.reason);
    }
    this.sizeCanvas();
    window.addEventListener('resize', this.resizeHandler);
    XR8.clearCameraPipelineModules();
    XR8.XrController.configure({ disableWorldTracking: false, scale: 'responsive', enableLighting: false });
    XR8.addCameraPipelineModules([XR8.GlTextureRenderer.pipelineModule(), XR8.XrController.pipelineModule(), this.module()]);
    this.running = true;
    XR8.run({
      canvas,
      allowedDevices: this.opts.allowAnyDevice ? XR8.XrConfig.device().ANY : XR8.XrConfig.device().MOBILE,
      cameraConfig: { direction: XR8.XrConfig.camera().BACK },
      glContextConfig: { alpha: false, preserveDrawingBuffer: false },
    });
  }

  private module() {
    const self = this;
    return {
      name: 'memorypalace-spatial',
      onStart: () => { self.updateProjection(); self.setStatus('initializing', 'Move the phone slowly to scan the room'); },
      onCanvasSizeChange: () => self.updateProjection(),
      onDeviceOrientationChange: () => { self.sizeCanvas(); self.updateProjection(); },
      onCameraStatusChange: ({ status, video }: { status: string; video?: HTMLVideoElement }) => {
        self.cameraStatuses.push(status);
        if (status === 'requesting') self.setStatus('starting', 'Waiting for camera permission…');
        else if (status === 'hasVideo' && video) self.video = video;
        else if (status === 'failed') self.setStatus('failed', 'Camera permission denied or camera unavailable');
      },
      onUpdate: ({ processCpuResult }: { processCpuResult: { reality?: { rotation?: { w: number; x: number; y: number; z: number }; position?: { x: number; y: number; z: number }; intrinsics?: number[]; trackingStatus?: string; trackingReason?: string } } }) => {
        const r = processCpuResult?.reality; if (!r) return;
        if (r.position) self.pose.position.set(r.position.x, r.position.y, r.position.z);
        if (r.rotation) self.pose.quaternion.set(r.rotation.x, r.rotation.y, r.rotation.z, r.rotation.w);
        if (r.intrinsics) self.pose.projection = r.intrinsics;
        self.pose.frame++;
        const st: TrackingStatus = r.trackingStatus === 'NORMAL' ? 'normal' : r.trackingReason === 'INITIALIZING' ? 'initializing' : 'limited';
        if (st !== self.pose.status) self.setStatus(st, st === 'limited' ? 'Tracking limited — move slowly, point at textured surfaces, add light' : st === 'initializing' ? 'Move the phone slowly to scan the room' : undefined);
      },
      onRender: () => {
        // The feed was just drawn into the engine canvas: copy it now (before compositing) for vision snapshots.
        if (self.pendingCapture.length && self.canvas) {
          const reqs = self.pendingCapture.splice(0);
          for (const r of reqs) {
            try {
              const c = self.canvas, k = Math.min(1, r.maxEdge / Math.max(c.width, c.height));
              const out = document.createElement('canvas'); out.width = Math.round(c.width * k); out.height = Math.round(c.height * k);
              out.getContext('2d')!.drawImage(c, 0, 0, out.width, out.height);
              r.resolve(out.toDataURL('image/jpeg', 0.72));
            } catch { r.resolve(null); }
          }
        }
        self.onRender?.();
        spectatorHook.tick?.(); // Live Spectator: composite while the WebGL buffers are still valid
      },
      onException: (e: unknown) => self.setStatus('failed', `Tracking engine error: ${e instanceof Error ? e.message : String(e)}`),
    };
  }

  hitTest(x: number, y: number): HitResult | null {
    const XR8 = window.XR8; if (!XR8 || !this.running) return null;
    try {
      const hits = XR8.XrController.hitTest(x, y, ['FEATURE_POINT', 'ESTIMATED_SURFACE', 'DETECTED_SURFACE']) as { type: string; position: { x: number; y: number; z: number } }[];
      const best = hits?.find((h) => h.type === 'DETECTED_SURFACE') ?? hits?.find((h) => h.type === 'ESTIMATED_SURFACE') ?? hits?.[0];
      return best ? { position: new THREE.Vector3(best.position.x, best.position.y, best.position.z), kind: best.type } : null;
    } catch { return null; }
  }

  recenter() { try { window.XR8?.XrController.recenter(); this.setStatus('initializing', 'Recalibrating — move the phone slowly'); } catch { /* ignore */ } }
  getVideo() { return this.video; }
  captureFrame(maxEdge = 896): Promise<string | null> {
    if (!this.running) return Promise.resolve(null);
    return new Promise((resolve) => { this.pendingCapture.push({ maxEdge, resolve }); setTimeout(() => resolve(null), 1500); });
  }

  stop() {
    window.removeEventListener('resize', this.resizeHandler);
    const XR8 = window.XR8;
    if (XR8 && this.running) { try { XR8.stop(); } catch { /* ignore */ } try { XR8.clearCameraPipelineModules(); } catch { /* ignore */ } }
    this.running = false; this.video = null; this.onRender = null;
    this.setStatus('off');
  }
}
