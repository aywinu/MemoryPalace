import * as THREE from 'three';
export interface OrientationSample {
  /** DeviceOrientationEvent angles in degrees. */
  alpha: number;
  beta: number;
  gamma: number;
  /** screen.orientation.angle in degrees (0, 90, -90/270, 180). */
  screenAngle: number;
  /** alpha captured at calibration — the direction that counts as "forward". */
  alphaOffset: number;
}

const zee = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90° about X: camera looks out the back of the device
const euler = new THREE.Euler();
const q0 = new THREE.Quaternion();
const DEG = Math.PI / 180;

export function orientationToQuaternion(sample: OrientationSample, out: THREE.Quaternion): THREE.Quaternion {
  euler.set(sample.beta * DEG, (sample.alpha - sample.alphaOffset) * DEG, -sample.gamma * DEG, 'YXZ');
  out.setFromEuler(euler);
  out.multiply(q1);
  out.multiply(q0.setFromAxisAngle(zee, -sample.screenAngle * DEG));
  return out;
}

