import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api, ICE, waitIce, type SpectatorMeta } from './sender';
import './spectator.css';

/** Live Spectator Mode — laptop side: receives the phone's composited AR view (+ GPT Live voice) over WebRTC. */
type Conn = 'waiting' | 'connecting' | 'live' | 'lost';

function roomId(): string {
  const u = new URL(window.location.href);
  let r = u.searchParams.get('room');
  if (!r || !/^[a-z0-9]{6,32}$/.test(r)) {
    r = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
    u.searchParams.set('room', r); window.history.replaceState(null, '', u);
  }
  return r;
}

export default function SpectatorPage() {
  const [room] = useState(roomId);
  const [conn, setConn] = useState<Conn>('waiting');
  const [qr, setQr] = useState<string | null>(null);
  const [phoneUrl, setPhoneUrl] = useState('');
  const [muted, setMuted] = useState(true);
  const [meta, setMeta] = useState<SpectatorMeta>({});
  const [showQr, setShowQr] = useState(true);
  const [fs, setFs] = useState(false);
  const [res, setRes] = useState('');
  const [relayLive, setRelayLive] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [imgKey, setImgKey] = useState(0);
  useEffect(() => { if (relayLive) { setImgKey((k) => k + 1); setShowQr(false); } }, [relayLive]);
  const video = useRef<HTMLVideoElement>(null);
  const bg = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  useEffect(() => {
    fetch('/api/ar/info').then((r) => r.json()).then((info: { lan: string[]; phonePort: number }) => {
      const host = info.lan?.[0]; if (!host) return;
      const url = `https://${host}:${info.phonePort}/ar-classroom?spectate=${room}`;
      setPhoneUrl(url);
      void QRCode.toDataURL(url, { margin: 1, width: 300, color: { dark: '#0b1220', light: '#ffffff' } }).then(setQr);
    }).catch(() => undefined);
  }, [room]);

  useEffect(() => {
    let handled = 0, stopped = false, busy = false;
    const stream = new MediaStream();
    const attach = () => { for (const v of [video.current, bg.current]) if (v && v.srcObject !== stream) { v.srcObject = stream; void v.play().catch(() => undefined); } };
    const accept = async (v: number, sdp: string) => {
      pcRef.current?.close();
      stream.getTracks().forEach((t) => stream.removeTrack(t));
      const pc = new RTCPeerConnection(ICE); pcRef.current = pc;
      pc.ontrack = (e) => { stream.addTrack(e.track); attach(); };
      pc.ondatachannel = (e) => { e.channel.onmessage = (m) => { try { setMeta(JSON.parse(String(m.data)) as SpectatorMeta); } catch { /* ignore */ } }; };
      pc.onconnectionstatechange = () => {
        if (pc !== pcRef.current) return;
        const s = pc.connectionState;
        if (s === 'connected') { setConn('live'); setShowQr(false); }
        else if (s === 'connecting' || s === 'new') setConn('connecting');
        else if (s === 'failed' || s === 'disconnected') setConn('lost');
      };
      setConn('connecting');
      await pc.setRemoteDescription({ type: 'offer', sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await waitIce(pc);
      await api(room, '/answer', { v, sdp: pc.localDescription!.sdp });
    };
    const poll = async () => {
      if (stopped || busy) return; busy = true;
      try {
        const st = (await (await api(room)).json()) as { offerV: number; offerSdp: string | null; frameAt: number; now: number; meta: SpectatorMeta | null };
        const rl = st.frameAt > 0 && st.now - st.frameAt < 2500;
        setRelayLive(rl);
        if (rl && st.meta && pcRef.current?.connectionState !== 'connected') setMeta(st.meta);
        if (st.offerV > handled && st.offerSdp) { handled = st.offerV; await accept(st.offerV, st.offerSdp); }
      } catch { /* retry next tick */ } finally { busy = false; }
    };
    // Chrome hides LAN IPs behind .local mDNS names (unresolvable over an iPhone hotspot) unless the page holds a
    // media permission: grab the mic permission for a moment (no audio is recorded), then ask the phone for a fresh offer.
    const unlock = navigator.mediaDevices?.getUserMedia
      ? Promise.race([navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => { s.getTracks().forEach((t) => t.stop()); }).catch(() => undefined), new Promise((r) => setTimeout(r, 4000))])
      : Promise.resolve();
    void unlock.then(() => api(room, '/want', {})).then(poll);
    const t = setInterval(() => void poll(), 800);
    const sz = setInterval(() => {
      const v = video.current; if (v?.videoWidth) setRes(`${v.videoWidth}×${v.videoHeight}`);
      void api(room, '/log').then((r) => r.json()).then((d: { logs: string[] }) => setLogs(d.logs)).catch(() => undefined);
    }, 1500);
    return () => { stopped = true; clearInterval(t); clearInterval(sz); pcRef.current?.close(); pcRef.current = null; };
  }, [room]);

  useEffect(() => { const f = () => setFs(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  useEffect(() => { if (video.current) { video.current.muted = muted; if (!muted) void video.current.play().catch(() => undefined); } }, [muted]);

  const toggleFs = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => undefined); };
  const reconnect = () => { setConn('waiting'); void api(room, '/want', {}); };
  const rtc = conn === 'live';
  const relay = !rtc && relayLive;
  const label = rtc ? 'LIVE from iPhone' : relay ? 'LIVE from iPhone (relay)' : conn === 'connecting' ? 'Connecting…' : conn === 'lost' ? 'Connection lost — waiting for the iPhone' : 'Waiting for the iPhone';

  return (
    <div className={`sp-root${fs ? ' fs' : ''}`}>
      <video ref={bg} className="sp-bg" autoPlay muted playsInline />
      <video ref={video} className="sp-video" autoPlay muted playsInline style={{ visibility: rtc ? 'visible' : 'hidden' }} />
      {!rtc && <img className="sp-video" key={imgKey} src={`/api/ar/spectate/${room}/mjpeg?k=${imgKey}`} alt="" style={{ visibility: relay ? 'visible' : 'hidden' }} />}
      {meta.caption && (rtc || relay) && <div className="sp-caption">{meta.caption}</div>}
      <header className="sp-top">
        <a className="sp-btn" href="/ar-classroom">← AR Classroom</a>
        <div className={`sp-badge ${rtc || relay ? 'live' : conn}`}><i />{label}{(rtc || relay) && meta.track ? ` · ${meta.track}` : ''}</div>
        {meta.title && (rtc || relay) && <div className="sp-title">{meta.title}</div>}
        <div className="sp-spacer" />
        {conn === 'live' && <span className="sp-res">{res}</span>}
        <button className="sp-btn" onClick={() => setMuted(!muted)} title="GPT Live voice from the phone. Keep muted if the laptop is near the phone (echo).">{muted ? '🔇 Voice muted' : '🔊 Voice on'}</button>
        <button className="sp-btn" onClick={() => setShowQr(!showQr)}>QR</button>
        <button className="sp-btn" onClick={() => setShowLog(!showLog)}>Log</button>
        <button className="sp-btn" onClick={reconnect} title="Ask the phone to reconnect">↻</button>
        <button className="sp-btn primary" onClick={toggleFs}>{fs ? 'Exit fullscreen' : '⛶ Fullscreen'}</button>
      </header>
      {showLog && <pre className="sp-log">{logs.slice(-30).join('\n') || 'No messages from the phone yet.'}</pre>}
      {(showQr || (!rtc && !relay)) && (
        <section className="sp-qr">
          <h2>Live Spectator</h2>
          <p>Scan with the iPhone camera to mirror its AR view here.</p>
          {qr ? <img src={qr} alt="QR code for the iPhone" /> : <p>Loading QR… (needs the HTTPS phone server)</p>}
          <code>{phoneUrl}</code>
          <p className="sp-note">Accept the certificate warning, then use the AR Classroom normally. Everything you see on the phone — camera, 3D models, animations, your walking perspective — appears here. Same Wi-Fi/hotspot required.</p>
        </section>
      )}
    </div>
  );
}
