import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * "Window into the room" camera: the phone's orientation rotates the virtual
 * camera. This is NOT AR — nothing is anchored to the real world and there is
 * no positional tracking. The app (apps/web/src/mobile) owns sensor access and
 * permissions and writes samples into the ref; this component only reads them.
 */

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
const targetQuaternion = new THREE.Quaternion();
const DEG = Math.PI / 180;

export function orientationToQuaternion(sample: OrientationSample, out: THREE.Quaternion): THREE.Quaternion {
  euler.set(sample.beta * DEG, (sample.alpha - sample.alphaOffset) * DEG, -sample.gamma * DEG, 'YXZ');
  out.setFromEuler(euler);
  out.multiply(q1);
  out.multiply(q0.setFromAxisAngle(zee, -sample.screenAngle * DEG));
  return out;
}

export function OrientationCamera({ sample, eye = [0, 1.7, 5.5], smoothing = 10 }: { sample: RefObject<OrientationSample | null>; eye?: [number, number, number]; smoothing?: number }) {
  const camera = useThree((state) => state.camera);
  const initialised = useRef(false);

  useEffect(() => {
    camera.position.set(...eye);
    initialised.current = false;
  }, [camera, eye]);

  useFrame((_, dt) => {
    const current = sample.current;
    if (!current) return;
    orientationToQuaternion(current, targetQuaternion);
    if (!initialised.current) {
      camera.quaternion.copy(targetQuaternion);
      initialised.current = true;
    } else {
      camera.quaternion.slerp(targetQuaternion, 1 - Math.exp(-smoothing * dt));
    }
  });

  return null;
}
