import * as THREE from 'three';
import type { CameraPose, HitResult, TrackingProvider, TrackingStatus } from './tracking';
import { EYE_HEIGHT } from './xr8-provider';

/**
 * Rotation-only (3DoF) fallback using DeviceOrientationEvent. Objects stay in the same DIRECTION as the
 * phone turns, but walking around them is NOT tracked (no parallax). Always labelled as rotation-only.
 */
const zee = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // camera looks out the back of the device
const euler = new THREE.Euler();
const q0 = new THREE.Quaternion();

export class OrientationProvider implements TrackingProvider {
  readonly kind = 'orientation' as const;
  readonly label = 'Rotation only (3DoF) — no positional tracking';
  readonly ownsCamera = false;
  readonly drivesRenderLoop = false;
  readonly pose: CameraPose = { position: new THREE.Vector3(0, EYE_HEIGHT, 0), quaternion: new THREE.Quaternion(), projection: null, status: 'off', frame: 0 };
  onRender: (() => void) | null = null;
  private yawOffset = 0;
  private got = false;
  private onStatus: (s: TrackingStatus, d?: string) => void = () => undefined;
  private handler = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const orient = ((screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number) * THREE.MathUtils.DEG2RAD;
    euler.set(e.beta * THREE.MathUtils.DEG2RAD, (e.alpha * THREE.MathUtils.DEG2RAD) - this.yawOffset, -e.gamma * THREE.MathUtils.DEG2RAD, 'YXZ');
    const q = this.pose.quaternion.setFromEuler(euler);
    q.multiply(q1);
    q.multiply(q0.setFromAxisAngle(zee, -orient));
    this.pose.frame++;
    if (!this.got) { this.got = true; this.pose.status = 'normal'; this.onStatus('normal', 'Rotation-only tracking active'); }
  };

  async start({ onStatus }: { onStatus: (s: TrackingStatus, d?: string) => void }) {
    this.onStatus = onStatus;
    this.pose.status = 'initializing'; onStatus('initializing', 'Waiting for motion sensors…');
    window.addEventListener('deviceorientation', this.handler);
    setTimeout(() => { if (!this.got) { this.pose.status = 'failed'; onStatus('failed', 'No motion sensor data (permission denied or unsupported device)'); } }, 4000);
  }
  stop() { window.removeEventListener('deviceorientation', this.handler); this.pose.status = 'off'; this.got = false; }
  /** Rotation-only has no geometry: "hit" = a point 1.6 m ahead along the view direction, at chest height. */
  hitTest(): HitResult | null {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.pose.quaternion); dir.y = 0;
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    dir.normalize();
    return { position: this.pose.position.clone().addScaledVector(dir, 1.6).setY(EYE_HEIGHT - 0.55), kind: 'IN_FRONT' };
  }
  recenter() {
    // Re-zero heading so "forward" is where the phone points now.
    const e = new THREE.Euler().setFromQuaternion(this.pose.quaternion, 'YXZ');
    this.yawOffset += e.y;
  }
  getVideo() { return null; }
}
