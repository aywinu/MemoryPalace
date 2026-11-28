/** Device capability helpers. No user-agent sniffing beyond what is unavoidable. */

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
}

export function isIOS(): boolean {
  // iPadOS reports as Mac; touch points disambiguate.
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** 'low' on small touch devices with few cores, or with ?quality=low. */
export function detectQuality(): 'high' | 'low' {
  const forced = new URLSearchParams(window.location.search).get('quality');
  if (forced === 'low' || forced === 'high') return forced;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  return isTouchDevice() && (memory <= 4 || cores <= 4) ? 'low' : 'high';
}

/** Microphone and motion sensors require a secure context (HTTPS or localhost). */
export function secureContextHint(): string | null {
  if (window.isSecureContext) return null;
  return 'This page is not served over HTTPS, so the browser blocks the microphone and motion sensors. Use https:// (VITE_DEV_HTTPS=1) or localhost.';
}
