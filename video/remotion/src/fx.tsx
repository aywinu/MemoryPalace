import { AbsoluteFill, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { body, C, display } from './theme';

/** Twinkling starfield + drifting glow particles (deterministic). */
export const Starfield = ({ count = 160, opacity = 1 }: { count?: number; opacity?: number }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity }}>
      {Array.from({ length: count }, (_, i) => {
        const x = random(`x${i}`) * 1920, y0 = random(`y${i}`) * 1080, s = 1 + random(`s${i}`) * 2.6;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(f / (12 + random(`t${i}`) * 30) + i));
        const y = (y0 - f * (0.15 + random(`v${i}`) * 0.5) + 1080) % 1080;
        const glow = i % 9 === 0;
        return <div key={i} style={{ position: 'absolute', left: x, top: y, width: glow ? s * 3 : s, height: glow ? s * 3 : s, borderRadius: '50%', background: glow ? C.gold : '#fff', opacity: tw * (glow ? 0.9 : 0.75), boxShadow: glow ? `0 0 ${s * 8}px ${C.gold}` : `0 0 ${s * 3}px #cfd8ff` }} />;
      })}
    </AbsoluteFill>
  );
};

/** Diagonal light sweep across the frame. */
export const LightSweep = ({ start, duration = 40 }: { start: number; duration?: number }) => {
  const f = useCurrentFrame();
  const x = interpolate(f, [start, start + duration], [-900, 2400], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ background: `linear-gradient(105deg, transparent ${x - 300}px, rgba(255,240,200,0.0) ${x - 200}px, rgba(255,240,200,0.35) ${x}px, rgba(255,240,200,0.0) ${x + 200}px, transparent ${x + 300}px)`, mixBlendMode: 'screen' }} />;
};

/** Letter-by-letter springy title with glow. */
export const GlowTitle = ({ text, start, size = 150, color = '#fff' }: { text: string; start: number; size?: number; color?: string }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ display: 'flex', justifyContent: 'center', fontFamily: display, fontWeight: 700, fontSize: size, color, letterSpacing: 2 }}>
      {[...text].map((ch, i) => {
        const p = spring({ frame: f - start - i * 2.2, fps, config: { damping: 11, stiffness: 140, mass: 0.6 } });
        return (
          <span key={i} style={{ display: 'inline-block', transform: `translateY(${(1 - p) * 70}px) scale(${0.6 + 0.4 * p})`, opacity: p, textShadow: `0 0 ${30 * p}px rgba(164,139,255,0.9), 0 0 ${80 * p}px rgba(123,97,255,0.6), 0 6px 24px rgba(0,0,0,0.35)`, whiteSpace: 'pre' }}>
            {ch}
          </span>
        );
      })}
    </div>
  );
};

/** Pill caption that pops in and out. */
export const Caption = ({ text, from, to, y = 880, accent = C.violet, icon }: { text: string; from: number; to: number; y?: number; accent?: string; icon?: string }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < from - 2 || f > to + 12) return null;
  const pin = spring({ frame: f - from, fps, config: { damping: 14, stiffness: 160 } });
  const pout = interpolate(f, [to, to + 10], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const p = Math.min(pin, pout);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: y, display: 'flex', justifyContent: 'center', opacity: p, transform: `translateY(${(1 - p) * 30}px) scale(${0.9 + 0.1 * p})` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '18px 34px', borderRadius: 999, background: 'rgba(16,14,40,0.72)', backdropFilter: 'blur(14px)', border: `2px solid ${accent}`, boxShadow: `0 10px 40px rgba(0,0,0,0.35), 0 0 40px ${accent}55`, color: '#fff', fontFamily: body, fontWeight: 800, fontSize: 46 }}>
        {icon && <span style={{ fontSize: 44 }}>{icon}</span>}
        <span>{text}</span>
      </div>
    </div>
  );
};

/** "LIVE · GPT-Live" badge with pulsing dot. */
export const LiveBadge = () => {
  const f = useCurrentFrame();
  const pulse = 0.55 + 0.45 * Math.abs(Math.sin(f / 9));
  return (
    <div style={{ position: 'absolute', top: 44, right: 54, display: 'flex', alignItems: 'center', gap: 14, padding: '12px 24px', borderRadius: 999, background: 'rgba(10,30,24,0.78)', border: `2px solid ${C.live}`, color: '#fff', fontFamily: body, fontWeight: 900, fontSize: 30, letterSpacing: 2, boxShadow: `0 0 30px ${C.live}66` }}>
      <span style={{ width: 16, height: 16, borderRadius: '50%', background: C.live, opacity: pulse, boxShadow: `0 0 18px ${C.live}` }} />
      LIVE · GPT-LIVE
    </div>
  );
};

/** Learner speech subtitle (bottom-left, chat-bubble style). */
export const SpeechBubble = ({ text, from, to }: { text: string; from: number; to: number }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < from || f > to + 10) return null;
  const p = Math.min(spring({ frame: f - from, fps, config: { damping: 15 } }), interpolate(f, [to, to + 10], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  return (
    <div style={{ position: 'absolute', left: 70, bottom: 90, maxWidth: 1000, opacity: p, transform: `translateX(${(1 - p) * -40}px)` }}>
      <div style={{ fontFamily: body, fontWeight: 800, fontSize: 26, color: C.gold, letterSpacing: 3, marginBottom: 8 }}>🎙 LEARNER</div>
      <div style={{ padding: '20px 30px', borderRadius: '28px 28px 28px 6px', background: 'rgba(123,97,255,0.92)', color: '#fff', fontFamily: body, fontWeight: 800, fontSize: 44, boxShadow: '0 12px 40px rgba(0,0,0,0.35)' }}>"{text}"</div>
    </div>
  );
};
