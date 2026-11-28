import { useCallback, useSyncExternalStore } from 'react';

/** Live result of a CSS media query (false where matchMedia is unavailable). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const list = window.matchMedia(query);
      // On rotation some browsers (iOS Safari, emulators) fire events while the old
      // size is still reported, then nothing more. Re-check on the next frame and
      // shortly after; React ignores unchanged results, so extra checks are cheap.
      let timer: ReturnType<typeof setTimeout> | undefined;
      let frame = 0;
      const onChange = () => {
        notify();
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(notify);
        clearTimeout(timer);
        timer = setTimeout(notify, 300);
      };
      list.addEventListener?.('change', onChange);
      window.addEventListener('resize', onChange);
      window.addEventListener('orientationchange', onChange);
      return () => {
        list.removeEventListener?.('change', onChange);
        window.removeEventListener('resize', onChange);
        window.removeEventListener('orientationchange', onChange);
        cancelAnimationFrame(frame);
        clearTimeout(timer);
      };
    },
    [query],
  );
  const get = () => (typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches);
  return useSyncExternalStore(subscribe, get, () => false);
}

/** Phone held sideways: little vertical room, so the guide UI must stay out of the scene. */
export const PHONE_LANDSCAPE_QUERY = '(orientation: landscape) and (max-height: 500px)';
