/**
 * Records a REAL GPT-Live session of Memory Palace for the pitch video.
 *  - Google Chrome (headed → GPU rendering) via playwright-core, fake microphone = learner TTS track
 *  - Video: CDP screencast JPEG frames with timestamps (higher quality than recordVideo)
 *  - Audio: mic + GPT-Live remote audio mixed inside the page with MediaRecorder
 * Usage: node video/recorder/record.mjs   (dev servers running, OPENAI_API_KEY set on the server)
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'out/raw');
const MIC = resolve(ROOT, 'audio/learner-mic.wav');
const MIC_SECONDS = 109.5;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(resolve(OUT, 'frames'), { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${MIC}%noloop`,
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=1600,940',
  ],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, permissions: ['microphone'] });
await context.addInitScript(() => {
  const m = (window.__mp = { chunks: [] });
  const tryStart = () => {
    if (m.rec || !m.mic || !m.remote) return;
    const ctx = new AudioContext({ sampleRate: 48000 });
    const dest = ctx.createMediaStreamDestination();
    ctx.createMediaStreamSource(m.mic).connect(dest);
    ctx.createMediaStreamSource(m.remote).connect(dest);
    m.rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
    m.rec.ondataavailable = (e) => e.data.size && m.chunks.push(e.data);
    m.rec.start(1000);
    m.startedWall = Date.now();
  };
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await gum(c); m.mic = s; m.micWall = Date.now(); tryStart(); return s; };
  const Orig = window.RTCPeerConnection;
  function Wrapped(...a) { const pc = new Orig(...a); pc.addEventListener('track', (e) => { m.remote = e.streams[0] ?? new MediaStream([e.track]); tryStart(); }); return pc; }
  Wrapped.prototype = Orig.prototype;
  window.RTCPeerConnection = Wrapped;
});

const page = await context.newPage();
page.on('console', (msg) => { const t = msg.text(); if (/error|GPT-Live|session/i.test(t) && !/synchronously/.test(t)) console.log('[page]', t.slice(0, 200)); });

// Screencast frames.
const cdp = await context.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const i = frames.length;
  frames.push(metadata.timestamp);
  writeFileSync(resolve(OUT, 'frames', `${String(i).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1600, maxHeight: 900, everyNthFrame: 1 });
const t0 = Date.now() / 1000;

await page.goto('http://localhost:5173/?voice=live', { waitUntil: 'load' });
await page.waitForTimeout(9000); // cinematic world intro + model loading
await page.getByRole('button', { name: /Start talking|Talk/ }).first().click();
console.log('clicked Start talking');
await page.waitForFunction(() => window.__mp?.startedWall, null, { timeout: 30000 });
const info = await page.evaluate(() => ({ startedWall: window.__mp.startedWall, micWall: window.__mp.micWall }));
console.log('live audio started', info);
await page.waitForTimeout((MIC_SECONDS + 6) * 1000);

const audioB64 = await page.evaluate(async () => {
  const m = window.__mp;
  await new Promise((r) => { m.rec.onstop = r; m.rec.stop(); });
  const blob = new Blob(m.chunks, { type: 'audio/webm' });
  return await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
});
writeFileSync(resolve(OUT, 'session-audio.webm'), Buffer.from(audioB64, 'base64'));
await cdp.send('Page.stopScreencast');
const transcript = await page.evaluate(() => [...document.querySelectorAll('.mp-bubble')].map((b) => `${b.className.includes('user') ? 'USER' : 'GUIDE'}: ${b.textContent}`));
writeFileSync(resolve(OUT, 'meta.json'), JSON.stringify({ t0, frames, audioStartWall: info.startedWall / 1000, micStartWall: info.micWall / 1000, transcript }, null, 1));
console.log(`frames: ${frames.length}, transcript lines: ${transcript.length}`);
await browser.close();
