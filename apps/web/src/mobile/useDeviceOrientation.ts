import { useCallback, useEffect, useRef, useState } from 'react';
import type { OrientationSample } from '@memory-palace/scene-engine';
import { secureContextHint } from './device';

/**
 * Optional "look around the room by moving your phone" mode.
 * Handles: feature detection, iOS 13+ permission (must be called from a tap),
 * secure-context requirement, devices that fire events with null angles,
 * calibration (current heading = forward) and screen rotation.
 * NOT AR: no world anchoring, no positional tracking.
 */

export type OrientationStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unsupported' | 'no-data' | 'insecure';

type PermissionCapableEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

function screenAngle(): number {
  const angle = screen.orientation?.angle ?? (window as Window & { orientation?: number }).orientation ?? 0;
  return Number(angle) || 0;
}

export function useDeviceOrientation() {
  const sample = useRef<OrientationSample | null>(null);
  const [status, setStatus] = useState<OrientationStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const listenerRef = useRef<((event: DeviceOrientationEvent) => void) | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const calibrateNext = useRef(true);

  const stop = useCallback(() => {
    if (listenerRef.current) window.removeEventListener('deviceorientation', listenerRef.current);
    listenerRef.current = null;
    if (watchdog.current) clearTimeout(watchdog.current);
    sample.current = null;
    setStatus('idle');
  }, []);

  const start = useCallback(async (): Promise<boolean> => {
    const insecure = secureContextHint();
    if (insecure) {
      setStatus('insecure');
      setMessage(insecure);
      return false;
    }
    if (typeof DeviceOrientationEvent === 'undefined') {
      setStatus('unsupported');
      setMessage('This browser has no motion sensors API. Use touch to look around.');
      return false;
    }
    setStatus('requesting');
    const Ctor = DeviceOrientationEvent as PermissionCapableEvent;
    if (typeof Ctor.requestPermission === 'function') {
      try {
        const result = await Ctor.requestPermission();
        if (result !== 'granted') {
          setStatus('denied');
          setMessage('Motion access was denied. On iPhone: reload and tap Allow, or enable Motion & Orientation Access in Safari settings.');
          return false;
        }
      } catch {
        setStatus('denied');
        setMessage('Motion permission must be requested from a tap. Try the button again.');
        return false;
      }
    }

    calibrateNext.current = true;
    const listener = (event: DeviceOrientationEvent) => {
      if (event.alpha === null || event.beta === null || event.gamma === null) return;
      if (watchdog.current) {
        clearTimeout(watchdog.current);
        watchdog.current = null;
      }
      const previous = sample.current;
      const alphaOffset = calibrateNext.current || !previous ? event.alpha : previous.alphaOffset;
      calibrateNext.current = false;
      sample.current = { alpha: event.alpha, beta: event.beta, gamma: event.gamma, screenAngle: screenAngle(), alphaOffset };
      setStatus((current) => (current === 'active' ? current : 'active'));
    };
    listenerRef.current = listener;
    window.addEventListener('deviceorientation', listener);
    // Desktop browsers often expose the API but never deliver real angles.
    watchdog.current = setTimeout(() => {
      if (!sample.current) {
        stop();
        setStatus('no-data');
        setMessage('No motion data from this device (common on laptops). Touch / mouse controls still work.');
      }
    }, 1500);
    setMessage(null);
    return true;
  }, [stop]);

  /** "Reset view": the direction the phone points now becomes forward. */
  const calibrate = useCallback(() => {
    calibrateNext.current = true;
  }, []);

  useEffect(() => stop, [stop]);

  return { sample, status, message, start, stop, calibrate };
}
