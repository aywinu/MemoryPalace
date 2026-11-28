import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'no-device' | 'disconnected' | 'error' | 'insecure';
export interface CamDevice { deviceId: string; label: string; isIphone: boolean }

const KEY = 'ar.camera.deviceId';
const IPHONE = /iphone|continuity/i;
export const isIOSPhone = () => /iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 && /Mobile/.test(navigator.userAgent));
export const isMobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

function pickPreferred(devices: CamDevice[], saved: string | null): CamDevice | undefined {
  const savedDev = saved ? devices.find((d) => d.deviceId === saved) : undefined;
  if (savedDev) return savedDev;
  return devices.find((d) => d.isIphone && !/desk view/i.test(d.label)) ?? devices[0];
}

/** Camera access + Continuity-Camera-aware device selection. Releases every track on unmount/pagehide. */
export function useCamera(enabled = true) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<CamDevice[]>([]);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user' | 'device'>('device');
  const gen = useRef(0);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const refreshDevices = useCallback(async (): Promise<CamDevice[]> => {
    const all = await navigator.mediaDevices.enumerateDevices();
    const cams = all.filter((d) => d.kind === 'videoinput').map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}`, isIphone: IPHONE.test(d.label) }));
    setDevices(cams);
    return cams;
  }, []);

  const start = useCallback(async (wanted?: string | null) => {
    const my = ++gen.current;
    if (!navigator.mediaDevices?.getUserMedia) { setStatus('insecure'); setError('Camera API unavailable: open this page over HTTPS (or localhost).'); return; }
    setStatus('requesting'); setError(null);
    stop();
    try {
      let stream: MediaStream;
      const mobile = isMobile();
      const base: MediaTrackConstraints = { width: { ideal: 1920 }, height: { ideal: 1080 } };
      if (wanted) {
        stream = await navigator.mediaDevices.getUserMedia({ video: { ...base, deviceId: { exact: wanted } }, audio: false });
      } else if (mobile) {
        stream = await navigator.mediaDevices.getUserMedia({ video: { ...base, facingMode: { ideal: 'environment' } }, audio: false });
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ video: base, audio: false }); // permission first so labels are populated
      }
      if (my !== gen.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const cams = await refreshDevices();
      // Desktop: prefer the iPhone (Continuity Camera) if it is available and nothing explicit was chosen.
      if (!wanted && !mobile) {
        const pref = pickPreferred(cams, localStorage.getItem(KEY));
        const cur = stream.getVideoTracks()[0]?.getSettings().deviceId;
        if (pref && pref.deviceId && pref.deviceId !== cur) {
          stream.getTracks().forEach((t) => t.stop());
          stream = await navigator.mediaDevices.getUserMedia({ video: { ...base, deviceId: { exact: pref.deviceId } }, audio: false });
          if (my !== gen.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        }
      }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0]!;
      const s = track.getSettings();
      setDeviceId(s.deviceId ?? null);
      setFacing(s.facingMode === 'user' ? 'user' : s.facingMode === 'environment' ? 'environment' : 'device');
      if (s.deviceId) localStorage.setItem(KEY, s.deviceId);
      track.addEventListener('ended', () => { if (streamRef.current === stream) { setStatus('disconnected'); setError('The camera was disconnected.'); void refreshDevices().then((c) => { const fb = c.find((d) => d.deviceId !== s.deviceId) ?? c[0]; if (fb) void start(fb.deviceId); }); } });
      const v = videoRef.current;
      if (v) { v.srcObject = stream; v.muted = true; v.setAttribute('playsinline', ''); await v.play().catch(() => undefined); }
      setStatus('active');
    } catch (e) {
      if (my !== gen.current) return;
      const err = e as DOMException;
      if (err.name === 'NotAllowedError' || err.name === 'SecurityError') { setStatus('denied'); setError('Camera permission was denied. Allow camera access for this site in your browser settings, then retry.'); }
      else if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') {
        if (wanted) { localStorage.removeItem(KEY); void start(null); return; }
        setStatus('no-device'); setError('No camera found.');
      } else { setStatus('error'); setError(err.message || 'Could not start the camera.'); }
    }
  }, [refreshDevices, stop]);

  useEffect(() => {
    if (!enabled) { gen.current++; stop(); setStatus('idle'); return; }
    void start(null);
    const onChange = () => void refreshDevices().then((cams) => {
      // An iPhone just became available (Continuity Camera) and we are not using one → switch to it.
      const cur = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
      const iph = cams.find((c) => c.isIphone && !/desk view/i.test(c.label));
      const curDev = cams.find((c) => c.deviceId === cur);
      if (!isMobile() && iph && curDev && !curDev.isIphone && !localStorage.getItem(KEY + '.manual')) void start(iph.deviceId);
    }).catch(() => undefined);
    navigator.mediaDevices?.addEventListener?.('devicechange', onChange);
    const onHide = () => stop();
    window.addEventListener('pagehide', onHide);
    return () => { gen.current++; navigator.mediaDevices?.removeEventListener?.('devicechange', onChange); window.removeEventListener('pagehide', onHide); stop(); };
  }, [start, stop, refreshDevices, enabled]);

  const select = useCallback((id: string) => { localStorage.setItem(KEY + '.manual', '1'); void start(id); }, [start]);
  const flip = useCallback(() => {
    // Mobile: toggle rear/front camera
    const front = facing === 'user';
    gen.current++;
    stop();
    void (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: front ? 'environment' : 'user' } }, audio: false });
        streamRef.current = s; if (videoRef.current) { videoRef.current.srcObject = s; await videoRef.current.play().catch(() => undefined); }
        setFacing(front ? 'environment' : 'user'); setStatus('active');
      } catch { void start(null); }
    })();
  }, [facing, start, stop]);

  return { videoRef, status, error, devices, deviceId, facing, select, retry: () => start(null), flip };
}

export function useMicDevices() {
  const [mics, setMics] = useState<{ deviceId: string; label: string }[]>([]);
  const [micId, setMicId] = useState<string | undefined>(() => localStorage.getItem('ar.mic.deviceId') ?? undefined);
  const refresh = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const all = await navigator.mediaDevices.enumerateDevices();
    setMics(all.filter((d) => d.kind === 'audioinput' && d.deviceId).map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Microphone ${i + 1}` })));
  }, []);
  useEffect(() => { void refresh(); navigator.mediaDevices?.addEventListener?.('devicechange', refresh); return () => navigator.mediaDevices?.removeEventListener?.('devicechange', refresh); }, [refresh]);
  const choose = (id: string) => { setMicId(id || undefined); if (id) localStorage.setItem('ar.mic.deviceId', id); else localStorage.removeItem('ar.mic.deviceId'); };
  return { mics, micId, choose, refresh };
}
