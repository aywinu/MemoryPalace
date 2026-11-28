import { AbsoluteFill, Audio, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Caption, GlowTitle, LightSweep, LiveBadge, SpeechBubble, Starfield } from './fx';
import { body, C, display } from './theme';
import { CUTS, INTRO_WORLD_AT, PHONE_CUTS, TOUR_AT } from './cuts';

const FPS = 30;
const s = (sec: number) => Math.round(sec * FPS);

export type Narrator = 'default' | 'natural';
const VO_SUFFIX: Record<Narrator, string> = { default: '', natural: '-natural' };
const IDEA_SECONDS: Record<Narrator, number> = { default: 8.6, natural: 10.2 };

// Timeline (frames) — the idea section stretches to fit the chosen narrator take.
const INTRO = { from: 0, len: s(7) };
const LIVE_LEN = CUTS.reduce((n, c) => n + s(c.to - c.from), 0);
export const pitchFrames = (narrator: Narrator) => INTRO.len + s(IDEA_SECONDS[narrator]) + LIVE_LEN + PHONE_LEN_FRAMES + s(6.5);
const PHONE_LEN = PHONE_CUTS.reduce((n, c) => n + s(c.to - c.from), 0);
const PHONE_LEN_FRAMES = PHONE_LEN;
export const PITCH_FRAMES = pitchFrames('default');

const Session = ({ at, zoom = 1, blur = 0 }: { at: number; zoom?: number; blur?: number }) => (
  <AbsoluteFill style={{ transform: `scale(${zoom})`, filter: blur ? `blur(${blur}px)` : undefined }}>
    <OffthreadVideo src={staticFile('session.mp4')} startFrom={s(at)} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
  </AbsoluteFill>
);

const Intro = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reveal = interpolate(f, [70, 190], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const titleUp = spring({ frame: f - 120, fps, config: { damping: 16 } });
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 40%, #2b2464 0%, #120f2e 55%, #07060f 100%)' }}>
      <AbsoluteFill style={{ opacity: reveal }}>
        <Session at={INTRO_WORLD_AT} zoom={1.25 - 0.18 * reveal} blur={18 * (1 - reveal)} />
        <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(7,6,15,${0.75 - 0.45 * reveal}) 0%, rgba(7,6,15,${0.2}) 45%, rgba(7,6,15,0.65) 100%)` }} />
      </AbsoluteFill>
      <Starfield opacity={1 - reveal * 0.7} />
      <LightSweep start={18} duration={45} />
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', transform: `translateY(${-titleUp * 300}px) scale(${1 - titleUp * 0.35})` }}>
        <div style={{ fontSize: 90, color: C.gold, textShadow: `0 0 40px ${C.gold}`, opacity: interpolate(f, [4, 20], [0, 1], { extrapolateRight: 'clamp' }), transform: `rotate(${f * 1.5}deg)` }}>✦</div>
        <GlowTitle text="Memory Palace" start={10} size={160} />
        <div style={{ marginTop: 18, fontFamily: body, fontWeight: 800, fontSize: 46, color: '#e9e4ff', letterSpacing: 6, opacity: interpolate(f, [45, 70], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>STEP INSIDE YOUR KNOWLEDGE</div>
      </AbsoluteFill>
      <Caption text="We study in flat notes… and forget them." from={150} to={205} y={820} icon="📄" />
    </AbsoluteFill>
  );
};

const Idea = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Session at={INTRO_WORLD_AT + 7} zoom={1 + f / 2600} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(7,6,15,0.35), rgba(7,6,15,0) 30%, rgba(7,6,15,0.45))' }} />
      <Caption text="Every subject is an island" from={8} to={85} y={120} icon="🏝" />
      <Caption text="Every concept is a room" from={92} to={170} y={120} icon="🚪" accent={C.gold} />
      <Caption text="Built with your voice" from={176} to={250} y={120} icon="🎙" accent={C.live} />
    </AbsoluteFill>
  );
};

const LiveCut = ({ cut }: { cut: (typeof CUTS)[number] }) => {
  const f = useCurrentFrame();
  const len = s(cut.to - cut.from);
  const fade = Math.min(interpolate(f, [0, 8], [0, 1], { extrapolateRight: 'clamp' }), interpolate(f, [len - 8, len], [1, 0], { extrapolateLeft: 'clamp' }));
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: fade }}>
        <Session at={cut.from} zoom={cut.zoom ?? 1} />
      </AbsoluteFill>
      <Audio src={staticFile('session-audio.wav')} startFrom={s(cut.from)} endAt={s(cut.to)} volume={(fr) => interpolate(fr, [0, 6, len - 6, len], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
      <LiveBadge />
      {cut.say && <SpeechBubble text={cut.say} from={cut.sayAt ?? 4} to={cut.sayAt !== undefined ? cut.sayAt + 75 : 80} />}
      {cut.callout && <Caption text={cut.callout} from={cut.calloutAt ?? 40} to={len - 10} y={70} icon={cut.calloutIcon} accent={cut.calloutAccent ?? C.violet} />}
    </AbsoluteFill>
  );
};

/** Andrés' AR phone demo: vertical clip in a phone frame over a blurred, scaled copy. */
const Phone = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: f, fps, config: { damping: 16 } });
  let offset = 0;
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 50%, #2b2464, #0a0818)' }}>
      {PHONE_CUTS.map((c, i) => {
        const len = s(c.to - c.from), from = offset;
        offset += len;
        const local = f - from;
        if (local < -10 || local > len + 10) return null;
        const a = Math.min(interpolate(local, [-10, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }), interpolate(local, [len - 10, len + 10], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
        return (
          <Sequence key={i} from={from - 10} durationInFrames={len + 20}>
            <AbsoluteFill style={{ opacity: a * 0.55, filter: 'blur(40px)', transform: 'scale(1.3)' }}>
              <OffthreadVideo src={staticFile('andres.mp4')} startFrom={Math.max(0, s(c.from) - 10)} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </AbsoluteFill>
            <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', opacity: a }}>
              <div style={{ height: 980, aspectRatio: '576 / 1248', borderRadius: 54, padding: 14, background: '#0d0c18', boxShadow: '0 40px 120px rgba(0,0,0,0.6), 0 0 0 3px #3a3560, 0 0 80px rgba(123,97,255,0.35)', transform: `translateY(${(1 - enter) * 120}px) rotate(${(1 - enter) * -4}deg)` }}>
                <OffthreadVideo src={staticFile('andres.mp4')} startFrom={Math.max(0, s(c.from) - 10)} muted style={{ width: '100%', height: '100%', borderRadius: 42, objectFit: 'cover' }} />
              </div>
            </AbsoluteFill>
          </Sequence>
        );
      })}
      <Caption text="Scan a QR · your lesson appears in your room" from={10} to={140} y={60} icon="📱" accent={C.gold} />
      <Caption text="Real AR · world tracking · voice-built" from={150} to={PHONE_LEN - 15} y={60} icon="🧠" accent={C.live} />
    </AbsoluteFill>
  );
};

const Outro = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const card = spring({ frame: f - 75, fps, config: { damping: 14 } });
  return (
    <AbsoluteFill>
      <Session at={TOUR_AT} zoom={1.05} />
      <AbsoluteFill style={{ background: `rgba(10,8,30,${0.25 + 0.55 * card})` }} />
      <Caption text="Your world grows as you learn" from={4} to={70} y={120} icon="🌱" accent={C.gold} />
      <Starfield count={90} opacity={card} />
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', opacity: card, transform: `scale(${0.85 + 0.15 * card})` }}>
        <div style={{ fontSize: 80, color: C.gold, textShadow: `0 0 40px ${C.gold}` }}>✦</div>
        <div style={{ fontFamily: display, fontWeight: 700, fontSize: 140, color: '#fff', textShadow: '0 0 40px rgba(164,139,255,0.9)' }}>Memory Palace</div>
        <div style={{ fontFamily: body, fontWeight: 800, fontSize: 42, color: '#e9e4ff', letterSpacing: 5, marginTop: 10 }}>STEP INSIDE YOUR KNOWLEDGE</div>
        <div style={{ marginTop: 40, padding: '14px 30px', borderRadius: 999, border: `2px solid ${C.live}`, color: '#fff', fontFamily: body, fontWeight: 900, fontSize: 32, letterSpacing: 3 }}>BUILT ON GPT-LIVE · TRACK 3</div>
      </AbsoluteFill>
      <LightSweep start={80} duration={40} />
    </AbsoluteFill>
  );
};

export const Pitch = ({ narrator = 'default' }: { narrator?: Narrator }) => {
  const vo = (name: string) => staticFile(`${name}${VO_SUFFIX[narrator]}.wav`);
  const IDEA = { from: INTRO.len, len: s(IDEA_SECONDS[narrator]) };
  const LIVE_FROM = IDEA.from + IDEA.len;
  const PHONE = { from: LIVE_FROM + LIVE_LEN, len: PHONE_LEN };
  const OUTRO = { from: PHONE.from + PHONE.len, len: s(6.5) };
  // Music ducks under voice-over and live audio.
  const music = (fr: number) => {
    if (fr < INTRO.len + IDEA.len) return 0.35;
    if (fr < PHONE.from) return 0.1;
    if (fr < OUTRO.from) return 0.3;
    return interpolate(fr, [OUTRO.from, OUTRO.from + 30], [0.12, 0.45], { extrapolateRight: 'clamp' });
  };
  let at = LIVE_FROM;
  return (
    <AbsoluteFill style={{ background: '#07060f' }}>
      <Audio src={staticFile('music.wav')} volume={music} />
      <Sequence from={INTRO.from} durationInFrames={INTRO.len}><Intro /></Sequence>
      <Sequence from={IDEA.from} durationInFrames={IDEA.len}><Idea /></Sequence>
      <Sequence from={s(0.4)}><Audio src={vo('vo-hook')} /></Sequence>
      <Sequence from={IDEA.from + 4}><Audio src={vo('vo-idea')} /></Sequence>
      {CUTS.map((cut, i) => {
        const from = at;
        at += s(cut.to - cut.from);
        return <Sequence key={i} from={from} durationInFrames={s(cut.to - cut.from)}><LiveCut cut={cut} /></Sequence>;
      })}
      <Sequence from={PHONE.from} durationInFrames={PHONE.len}><Phone /></Sequence>
      <Sequence from={PHONE.from + 12}><Audio src={vo('vo-phone')} /></Sequence>
      <Sequence from={OUTRO.from} durationInFrames={OUTRO.len}><Outro /></Sequence>
      <Sequence from={OUTRO.from + 70}><Audio src={vo('vo-close')} /></Sequence>
    </AbsoluteFill>
  );
};
