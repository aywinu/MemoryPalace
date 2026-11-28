import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * "Window into the room" camera: the phone's orientation rotates the virtual
 * camera. This is NOT AR — nothing is anchored to the real world and there is
 * no positional tracking. The app (apps/web/src/mobile) owns sensor access and
 * permissions and writes samples into the ref; this component only reads them.
 */

import { orientationToQuaternion, type OrientationSample } from './orientation';
const targetQuaternion = new THREE.Quaternion();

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
