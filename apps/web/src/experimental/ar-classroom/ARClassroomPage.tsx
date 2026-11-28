import { Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import QRCode from 'qrcode';
import { ARCanvas } from './ARCanvas';
import { ArStore } from './ar-store';
import { createToolRunner } from './ar-tools';
import { ArLiveClient, type LiveStatus } from './live-adapter';
import { isMobile, useCamera, useMicDevices } from './useCamera';
import './ar-classroom.css';

class CanvasGuard extends Component<{ children: ReactNode }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: Error) { return { err: e.message }; }
  render() { return this.state.err ? <div className="ar-banner ar-glass err">3D view failed: {this.state.err}. Does this browser support WebGL? <button className="ar-chip" onClick={() => this.setState({ err: null })}>Retry</button></div> : this.props.children; }
}

type Pop = null | 'camera' | 'setup' | 'debug';
interface ArInfo { models: Record<string, string>; configured: boolean; lan: string[]; phonePort: number }

const Icon = {
  mic: <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4" />,
  micOff: <path d="M3 3l18 18M9 9v3a3 3 0 0 0 5 2.2M15 9.3V6a3 3 0 0 0-5.7-1.3M6 11a6 6 0 0 0 9.5 4.9M12 17v4" />,
  camera: <path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />,
  eye: <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  back: <path d="M15 5l-7 7 7 7" />,
  phone: <path d="M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2" />,
  flip: <path d="M4 8a8 8 0 0 1 14-3l2 2M20 16a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4" />,
  pause: <path d="M8 5v14M16 5v14" />,
  play: <path d="M7 5l12 7-12 7z" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
};
const Svg = ({ d, size = 20 }: { d: keyof typeof Icon; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{Icon[d]}</svg>
);

export default function ARClassroomPage() {
  const store = useMemo(() => new ArStore(), []);
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const cam = useCamera();
  const mic = useMicDevices();
  const [pop, setPop] = useState<Pop>(null);
  const [live, setLive] = useState<LiveStatus>('idle');
  const [liveErr, setLiveErr] = useState<string | null>(null);
  const [asst, setAsst] = useState(false);
  const [user, setUser] = useState(false);
  const [tools, setTools] = useState(0);
  const [muted, setMuted] = useState(false);
  const [caption, setCaption] = useState({ user: '', assistant: '' });
  const [consent, setConsent] = useState(() => localStorage.getItem('ar.vision.consent') === '1');
  const consentRef = useRef(consent);
  const [flash, setFlash] = useState<string | null>(null);
  const [visionBusy, setVisionBusy] = useState(false);
  const [info, setInfo] = useState<ArInfo | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [fps, setFps] = useState(0);
  const [sumOpen, setSumOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(() => window.innerWidth > 640 && window.innerHeight > 520);
  const [fullscreen, setFullscreen] = useState(false);
  const liveRef = useRef<ArLiveClient | null>(null);

  consentRef.current = consent;
  const runner = useMemo(() => createToolRunner({
    store,
    getVideo: () => cam.videoRef.current,
    hasVisionConsent: () => consentRef.current,
    onBackgroundResult: (note) => liveRef.current?.pushCommentary(note),
    onFrameSent: (thumb) => { setFlash(thumb); setTimeout(() => setFlash(null), 5000); },
  }), [store, cam.videoRef]);

  useEffect(() => { (window as unknown as { __ar: unknown }).__ar = { store, runner, cam, get client() { return liveRef.current; } }; }, [store, runner, cam]);
  useEffect(() => { fetch('/api/ar/info').then((r) => r.json()).then(setInfo).catch(() => undefined); }, []);
  useEffect(() => {
    if (!info?.lan?.length) return;
    const url = `https://${info.lan[0]}:${info.phonePort}/ar-classroom`;
    QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: '#0b1220', light: '#ffffff' } }).then(setQr).catch(() => undefined);
  }, [info]);
  useEffect(() => { store.setMetric('fps', fps); }, [fps, store]);
  useEffect(() => { const f = () => setFullscreen(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);

  // Release everything when leaving the page.
  useEffect(() => {
    const hide = () => liveRef.current?.dispose();
    window.addEventListener('pagehide', hide);
    return () => { window.removeEventListener('pagehide', hide); liveRef.current?.dispose(); liveRef.current = null; store.cancelAll('page left'); };
  }, [store]);

  const startLive = useCallback(async () => {
    setLiveErr(null);
    const client = new ArLiveClient({
      sessionEndpoint: '/api/ar/live/session',
      micDeviceId: mic.micId,
      getContext: () => store.describe(),
      runTool: (n, a) => runner.call(n, a),
      events: {
        status: (s, d) => { setLive(s); if (s === 'error' && d) setLiveErr(d); },
        speaking: setAsst, userSpeaking: setUser, toolsInFlight: setTools,
        error: (m) => { setLiveErr(m); store.log(`live error: ${m}`); },
        transcript: (role, text, final) => setCaption((c) => role === 'user' ? { ...c, user: final ? c.user : (c.user + text).slice(-220) } : { ...c, assistant: final ? c.assistant : (c.assistant + text).slice(-300) }),
        interrupted: () => { store.log('interruption detected'); setCaption((c) => ({ ...c, assistant: '' })); },
        firstAssistantDelta: ({ sinceUserMs, sinceInterruptMs }) => {
          if (sinceInterruptMs !== null) store.setMetric('interruptionResponseMs', sinceInterruptMs);
          else if (sinceUserMs !== null) store.setMetric('timeToFirstAudioMs', sinceUserMs);
          setCaption((c) => ({ user: c.user ? '' : c.user, assistant: '' }));
        },
        toolCall: (n) => store.log(`live→tool ${n}`),
        log: (m) => store.log(m),
      },
    });
    liveRef.current = client;
    try { await client.connect(); setMuted(false); } catch { /* status/err already set */ }
  }, [mic.micId, store, runner, cam]);

  const stopLive = useCallback(async () => { await liveRef.current?.disconnect(); liveRef.current = null; setAsst(false); setUser(false); setTools(0); setMuted(false); setCaption({ user: '', assistant: '' }); }, []);
  const onMic = () => {
    if (live === 'connecting') return;
    if (live !== 'connected') { void startLive(); return; }
    const m = !muted; liveRef.current?.setMuted(m); setMuted(m);
  };

  const inspectNow = async () => {
    setVisionBusy(true);
    const r = await runner.inspectNow('What am I looking at, and what is worth explaining?');
    setVisionBusy(false);
    if ('error' in r) store.setNotice(`Camera analysis: ${r.error}`);
    else liveRef.current?.pushContext(`The learner pressed Inspect. Camera shows: ${r.text}`.slice(0, 1700));
  };

  const toggleFullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => undefined); };
  const canFullscreen = typeof document.documentElement.requestFullscreen === 'function';

  const s = snap.state;
  const busyLabel = snap.activity === 'generating' ? 'Building visualization…' : snap.activity === 'updating' ? 'Updating scene…' : snap.activity === 'inspecting' ? 'Looking through the camera…' : tools > 0 ? 'Working…' : null;
  const mode: { key: string; label: string } =
    live === 'connecting' ? { key: 'connecting', label: 'Connecting to GPT Live…' }
    : live !== 'connected' ? { key: 'idle', label: live === 'error' ? 'Connection failed — tap to retry' : 'Tap to start talking' }
    : busyLabel ? { key: 'busy', label: busyLabel }
    : asst ? { key: 'speaking', label: 'Speaking — talk to interrupt' }
    : muted ? { key: 'muted', label: 'Muted' }
    : user ? { key: 'hearing', label: 'Listening…' }
    : { key: 'listening', label: 'Listening' };
  const connLabel = live === 'connected' ? 'GPT Live connected' : live === 'connecting' ? 'Connecting' : live === 'error' ? 'Error' : 'Not connected';
  const hasScene = s.order.length > 0;
  const mobile = isMobile();

  return (
    <div className="ar-root">
      <video ref={cam.videoRef} className={`ar-video${cam.facing === 'user' ? ' mirror' : ''}`} autoPlay muted playsInline />
      {cam.status !== 'active' && <div className="ar-backdrop" />}
      <CanvasGuard><ARCanvas state={s} clock={store.clock} onFps={setFps} /></CanvasGuard>

      {/* top bar */}
      <header className="ar-top">
        <a className="ar-glass ar-btn" href="/" aria-label="Back to Memory Palace" title="Back to Memory Palace"><Svg d="back" /><span className="ar-hide-sm">Memory Palace</span></a>
        <div className="ar-title ar-glass"><b>Live AR Classroom</b><i className={`ar-dot ${live}`} />{connLabel}</div>
        <div className="ar-spacer" />
        <button className={`ar-glass ar-icon${consent ? ' on' : ''}`} onClick={() => { const v = !consent; setConsent(v); localStorage.setItem('ar.vision.consent', v ? '1' : '0'); }} aria-pressed={consent} title={consent ? 'AI may look at single camera frames you request (click to revoke)' : 'Allow AI to analyse single camera frames'}><Svg d="eye" /></button>
        <button className="ar-glass ar-icon" onClick={() => void inspectNow()} disabled={visionBusy || cam.status !== 'active'} title="Inspect: send ONE frame to the AI now"><Svg d="camera" /></button>
        <button className="ar-glass ar-icon" onClick={() => { store.clear(); liveRef.current?.pushContext('The learner cleared the scene. It is empty now.'); }} disabled={!hasScene} title="Clear scene"><Svg d="trash" /></button>
        <button className="ar-glass ar-icon" onClick={() => setPop(pop === 'camera' ? null : 'camera')} title="Camera & microphone"><Svg d="flip" /></button>
        <button className="ar-glass ar-icon" onClick={() => setPop(pop === 'setup' ? null : 'setup')} title="Use your iPhone"><Svg d="phone" /></button>
        {canFullscreen && <button className="ar-glass ar-icon" onClick={toggleFullscreen} aria-pressed={fullscreen} title="Fullscreen"><Svg d="full" /></button>}
      </header>

      {/* scene card + parameters */}
      {hasScene && (
        <aside className={`ar-card ar-glass${cardOpen ? '' : ' collapsed'}`}>
          <h2 onClick={() => setCardOpen(!cardOpen)} role="button" aria-expanded={cardOpen}>{s.title}<span className="chev">{cardOpen ? '▾' : '▸'}</span></h2>
          {cardOpen && <>
          {s.summary && <p className={`sum${sumOpen ? ' open' : ''}`} onClick={() => setSumOpen(!sumOpen)} title="Tap to expand">{s.summary}</p>}
          {s.approximation && <p className="ar-approx">◇ {s.approximation}</p>}
          {s.parameterOrder.length > 0 && (
            <div className="ar-params">
              {s.parameterOrder.map((id) => { const p = s.parameters[id]!; return (
                <label key={id}><span>{p.label}<b>{Number(p.value.toFixed(2))}{p.unit ? ` ${p.unit}` : ''}</b></span>
                  <input type="range" min={p.min} max={p.max} step={(p.max - p.min) / 200} value={p.value} onChange={(e) => { store.setParameter(id, Number(e.target.value)); }} onPointerUp={() => liveRef.current?.pushContext(`Learner set ${id} to ${store.current.parameters[id]?.value}.`)} /></label>
              ); })}
            </div>
          )}
          <div className="ar-card-row">
            <button className="ar-chip" onClick={() => store.apply([{ op: 'set_playback', paused: !s.playback.paused }])}><Svg d={s.playback.paused ? 'play' : 'pause'} size={14} />{s.playback.paused ? 'Play' : 'Pause'}</button>
            <button className="ar-chip" onClick={() => store.apply([{ op: 'set_labels', ids: 'all', visible: s.labelsHidden }])}>{s.labelsHidden ? 'Show labels' : 'Hide labels'}</button>
            <select className="ar-chip" value={s.playback.speed} onChange={(e) => store.apply([{ op: 'set_playback', speed: Number(e.target.value) }])}>{[0.25, 0.5, 1, 2, 4].map((v) => <option key={v} value={v}>{v}×</option>)}</select>
          </div>
          </>}
        </aside>
      )}

      {/* empty-state hint */}
      {!hasScene && !snap.activity.match(/generating/) && cam.status === 'active' && live === 'connected' && !user && !asst && (
        <div className="ar-hint">Ask about anything you’d like to <em>see</em> — “show me how…”, “what’s inside…”, “let me change…”</div>
      )}

      {/* notices */}
      {cam.error && <div className="ar-banner ar-glass"><b>Camera:</b> {cam.error} <button className="ar-chip" onClick={() => void cam.retry()}>Retry</button></div>}
      {liveErr && <div className="ar-banner ar-glass err"><b>GPT Live:</b> {liveErr}<button className="ar-x" onClick={() => setLiveErr(null)}><Svg d="x" size={14} /></button></div>}
      {snap.notice && <div className="ar-banner ar-glass"><span>{snap.notice}</span><button className="ar-x" onClick={() => store.setNotice(null)}><Svg d="x" size={14} /></button></div>}
      {flash && <div className="ar-frame-sent ar-glass"><img src={flash} alt="Frame sent for AI analysis" /><span><b>Frame sent to AI</b><br />Only this single image; not stored.</span></div>}

      {/* captions + mic */}
      <footer className="ar-bottom">
        {(caption.assistant || caption.user) && <div className="ar-caption ar-glass">{caption.user && <p className="u">{caption.user}</p>}{caption.assistant && <p className="a">{caption.assistant}</p>}</div>}
        <div className="ar-mic-row">
          <button className={`ar-mic ${mode.key}`} onClick={onMic} aria-label={mode.label}>
            <span className="ring r1" /><span className="ring r2" />
            <Svg d={muted ? 'micOff' : 'mic'} size={30} />
          </button>
          {live === 'connected' && <button className="ar-glass ar-icon end" onClick={() => void stopLive()} title="End session"><Svg d="x" /></button>}
        </div>
        <div className={`ar-status ${mode.key}`}>{mode.label}</div>
      </footer>

      {/* popovers */}
      {pop === 'camera' && (
        <section className="ar-pop ar-glass">
          <h3>Camera</h3>
          <select value={cam.deviceId ?? ''} onChange={(e) => cam.select(e.target.value)}>
            {cam.devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.isIphone ? '📱 ' : ''}{d.label}</option>)}
          </select>
          {mobile && <button className="ar-chip" onClick={cam.flip}>Flip front / rear</button>}
          {!cam.devices.some((d) => d.isIphone) && !mobile && (
            <p className="ar-note"><b>iPhone camera not detected.</b> Continuity Camera needs: iPhone XR+ on iOS 16+ and macOS 13+; both signed in to the same Apple Account (2FA); “Continuity Camera” on (iPhone Settings › General › AirPlay &amp; Continuity); Wi-Fi + Bluetooth on and the devices close; iPhone propped in landscape, rear camera facing you (or plug in USB and trust the Mac); your iPhone must <i>not</i> be sharing its cellular connection (Personal Hotspot) with this Mac. A website cannot switch it on; once it appears, pick it above.</p>
          )}
          <h3>Microphone</h3>
          <select value={mic.micId ?? ''} onChange={(e) => mic.choose(e.target.value)} disabled={live === 'connected'}>
            <option value="">System default</option>
            {mic.mics.map((m) => <option key={m.deviceId} value={m.deviceId}>{m.label}</option>)}
          </select>
          <p className="ar-note">{live === 'connected' ? 'End the session to change the microphone.' : 'Microphone choice is independent of the camera.'}</p>
          <div className="ar-row"><button className="ar-chip" onClick={() => setPop('debug')}>Performance &amp; log</button><button className="ar-chip" onClick={() => setPop(null)}>Close</button></div>
        </section>
      )}
      {pop === 'setup' && (
        <section className="ar-pop ar-glass wide">
          <h3>Use your iPhone</h3>
          <div className="ar-two">
            <div><b>A · iPhone as the Mac’s camera</b><p className="ar-note">Continuity Camera (iOS 16+/macOS 13+, same Apple Account, Wi-Fi + Bluetooth, iPhone propped in landscape, not using Personal Hotspot with this Mac). It then appears in the camera list as “iPhone”.</p></div>
            <div><b>B · Open this page on the iPhone</b>
              {qr ? <img className="ar-qr" src={qr} alt="QR code to open on iPhone" /> : <p className="ar-note">Start the HTTPS server to get a QR.</p>}
              {info?.lan?.[0] && <p className="ar-note mono">https://{info.lan[0]}:{info.phonePort}/ar-classroom</p>}
              <p className="ar-note">Safari will warn about the self-signed certificate: tap “Show Details → visit this website”. Then allow camera &amp; microphone. Rear camera is used automatically.</p></div>
          </div>
          <p className="ar-note">Camera-overlay AR: models float in front of the live feed; they are <b>not</b> anchored to physical surfaces.</p>
          <button className="ar-chip" onClick={() => setPop(null)}>Close</button>
        </section>
      )}
      {pop === 'debug' && (
        <section className="ar-pop ar-glass wide mono">
          <h3>Measured performance</h3>
          <table className="ar-metrics"><tbody>
            <tr><td>Render FPS</td><td>{snap.metrics.fps || '—'}</td></tr>
            <tr><td>User speech → first assistant transcript (proxy for time to first audio)</td><td>{snap.metrics.timeToFirstAudioMs ?? '—'} ms</td></tr>
            <tr><td>Tool call → first visible objects</td><td>{snap.metrics.timeToFirstVisibleMs ?? '—'} ms</td></tr>
            <tr><td>Initial scene complete (request → applied)</td><td>{snap.metrics.timeToCompleteSceneMs ?? '—'} ms</td></tr>
            <tr><td>Scene modification applied</td><td>{snap.metrics.lastModifyMs ?? '—'} ms</td></tr>
            <tr><td>Interruption → next assistant transcript</td><td>{snap.metrics.interruptionResponseMs ?? '—'} ms</td></tr>
          </tbody></table>
          <pre className="ar-log">{snap.metrics.log.slice(-14).join('\n')}</pre>
          <button className="ar-chip" onClick={() => setPop(null)}>Close</button>
        </section>
      )}
    </div>
  );
}
