import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { VoiceAgentAdapter } from '@memory-palace/shared';
import type { useVoiceAgent } from '../hooks/useVoiceAgent';
import type { AppState } from '../state/navigation';
import { describeVoiceError, mockModeUrl } from '../integrations/voice-errors';
import { IconChat, IconClose, IconMic, IconMicOff, IconSend, IconSpeaker, IconStop } from './icons';

type Voice = ReturnType<typeof useVoiceAgent>;

interface DockProps {
  agent: VoiceAgentAdapter;
  voice: Voice;
  state: AppState;
  /** Phone in landscape: pill + caption + drawer instead of the full dock. */
  compact: boolean;
  chatOpen: boolean;
  onToggleChat: () => void;
}

const CAPTION_MS = 5000;

function suggestionsFor(state: AppState): string[] {
  const { location } = state;
  if (location.view === 'world') {
    return ['Create a snowy biology island with a windmill', 'Give me a tour', 'Make it night', 'Make physics volcanic'];
  }
  if (location.view === 'palace') {
    const byPalace: Record<string, string[]> = {
      'palace-mathematics': ["Let's learn multiplication"],
      'palace-physics': ['Why do objects fall?'],
      'palace-computer-science': ["What's the difference between TCP and UDP?"],
    };
    return [...(byPalace[location.palaceId] ?? []), 'Create a room for practice', 'Give this a windmill', 'Show me from above', 'Take me back outside'];
  }
  const byRoom: Record<string, string[]> = {
    'room-multiplication': ['Explain multiplication', 'Wait, show me only two baskets', 'Why are there twelve?', 'Show me another example', 'Save this as a new room'],
    'room-gravity': ['Why do objects fall?', 'What if there was no gravity?'],
    'room-computer-networks': ['TCP vs UDP?'],
  };
  return [...(byRoom[location.roomId] ?? ['Explain multiplication']), 'Go back', 'Take me back outside'];
}

/** Learner-facing status (never raw adapter states like "idle"/"connected"). */
function statusLabel(voice: Voice, isMock: boolean): string {
  if (isMock) return 'Typed demo';
  if (voice.speaking) return 'Speaking';
  switch (voice.status) {
    case 'connected':
      return voice.muted ? 'Muted' : 'Listening';
    case 'connecting':
      return 'Connecting…';
    case 'error':
      return 'Voice off';
    default:
      return 'Ready to talk';
  }
}

/**
 * The guide UI. Portrait/desktop: a dock with the conversation. Phone in
 * landscape: a small voice pill + one-line caption, with the full conversation
 * in a side drawer on demand, so the 3D scene keeps almost the whole screen.
 */
export function AgentDock(props: DockProps) {
  return props.compact ? <CompactDock {...props} /> : <FullDock {...props} />;
}

/* ── full dock (portrait, desktop) ─────────────────────────────────────── */

function FullDock({ agent, voice, state, chatOpen, onToggleChat }: DockProps) {
  const isMock = agent.kind === 'mock';
  // In the full dock "chatOpen" means the conversation is collapsed by the learner.
  const expanded = !chatOpen;

  return (
    <section className={`mp-dock mp-glass${expanded ? '' : ' mp-dock--collapsed'}`} aria-label="Palace guide">
      <header className="mp-dock__header">
        <ModeBadge isMock={isMock} label={agent.label} />
        <StatusText voice={voice} isMock={isMock} />
        <button type="button" className="mp-round mp-round--flat" onClick={onToggleChat} aria-label={expanded ? 'Hide conversation' : 'Show conversation'} aria-expanded={expanded}>
          {expanded ? <IconClose size={18} /> : <IconChat size={18} />}
        </button>
      </header>

      {expanded && (
        <>
          <Transcript voice={voice} isMock={isMock} limit={8} />
          <ErrorNotice voice={voice} isMock={isMock} />
          {isMock && <Suggestions voice={voice} state={state} />}
        </>
      )}

      {isMock ? <MockInput voice={voice} /> : <MicControls voice={voice} />}
    </section>
  );
}

/* ── compact dock (phone landscape) ────────────────────────────────────── */

function CompactDock({ agent, voice, state, chatOpen, onToggleChat }: DockProps) {
  const isMock = agent.kind === 'mock';
  const caption = useCaption(voice);

  return (
    <>
      {caption && (
        <p className={`mp-caption${caption.partial ? ' mp-caption--partial' : ''}${chatOpen ? ' mp-caption--beside-drawer' : ''}`} aria-live="polite">
          {caption.text}
        </p>
      )}

      {!chatOpen && (
        <div className="mp-toast-slot">
          <ErrorNotice voice={voice} isMock={isMock} compact />
        </div>
      )}

      {!chatOpen && (
        <section className="mp-pill mp-glass" aria-label="Palace guide">
          <ModeBadge isMock={isMock} label={agent.label} short />
          <StatusText voice={voice} isMock={isMock} />
          {!isMock && <MicControls voice={voice} compact />}
          <button type="button" className="mp-round mp-round--flat" onClick={onToggleChat} aria-expanded={false} aria-label="Show conversation" title="Conversation">
            <IconChat />
          </button>
        </section>
      )}

      {chatOpen && (
        <aside className="mp-drawer mp-glass" aria-label="Conversation">
          <header className="mp-dock__header">
            <ModeBadge isMock={isMock} label={agent.label} />
            <StatusText voice={voice} isMock={isMock} />
            <button type="button" className="mp-round mp-round--flat" onClick={onToggleChat} aria-label="Hide conversation">
              <IconClose />
            </button>
          </header>
          <Transcript voice={voice} isMock={isMock} limit={40} grow />
          <ErrorNotice voice={voice} isMock={isMock} />
          {isMock && <Suggestions voice={voice} state={state} />}
          {isMock ? <MockInput voice={voice} /> : <MicControls voice={voice} />}
        </aside>
      )}
    </>
  );
}

/** Latest assistant line, visible while streaming and for a few seconds after. */
function useCaption(voice: Voice): { text: string; partial: boolean } | null {
  const last = [...voice.transcript].reverse().find((item) => item.role === 'assistant');
  const [expiredId, setExpiredId] = useState<string | null>(null);

  useEffect(() => {
    if (!last || !last.final) return;
    const id = last.id;
    const timer = setTimeout(() => setExpiredId(id), CAPTION_MS);
    return () => clearTimeout(timer);
  }, [last?.id, last?.final, last?.text]);

  if (!last || !last.text.trim() || (last.final && expiredId === last.id)) return null;
  return { text: last.text.replace(/^\(Mock agent\)\s*/, ''), partial: !last.final };
}

/* ── shared pieces ─────────────────────────────────────────────────────── */

function ModeBadge({ isMock, label, short }: { isMock: boolean; label: string; short?: boolean }) {
  return (
    <span className={`mp-badge ${isMock ? 'mp-badge--mock' : 'mp-badge--live'}`} title={label}>
      {isMock ? (short ? 'MOCK' : 'MOCK AGENT') : 'GPT-Live'}
    </span>
  );
}

function StatusText({ voice, isMock }: { voice: Voice; isMock: boolean }) {
  return (
    <span className="mp-status">
      {voice.speaking && (
        <span className="mp-wave" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      )}
      {statusLabel(voice, isMock)}
    </span>
  );
}

function Transcript({ voice, isMock, limit, grow }: { voice: Voice; isMock: boolean; limit: number; grow?: boolean }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [voice.transcript]);
  const recent = voice.transcript.slice(-limit);

  return (
    <ol className={`mp-transcript${grow ? ' mp-transcript--grow' : ''}`} ref={list} aria-live="polite">
      {recent.length === 0 && (
        <li className="mp-transcript__empty">{isMock ? 'Type or tap a suggestion. The mock understands a few demo phrases.' : 'Tap the microphone and talk to your guide.'}</li>
      )}
      {recent.map((item) => (
        <li key={item.id} className={`mp-bubble mp-bubble--${item.role}${item.final ? '' : ' mp-bubble--partial'}`}>
          {item.text}
        </li>
      ))}
    </ol>
  );
}

function ErrorNotice({ voice, isMock, compact }: { voice: Voice; isMock: boolean; compact?: boolean }) {
  const toolFailed = voice.lastTool && !voice.lastTool.ok;
  const errorView = voice.error ? describeVoiceError(voice.error) : null;
  const connected = voice.status === 'connected';

  if (errorView) {
    return (
      <div className={`mp-notice${compact ? ' mp-notice--toast mp-glass' : ''}`} role="alert" title={errorView.detail}>
        <strong className="mp-notice__title">{errorView.title}</strong>
        <span className="mp-notice__text">{errorView.hint}</span>
        <span className="mp-notice__actions">
          {!isMock && !connected && voice.status !== 'connecting' && errorView.actions.includes('retry') && (
            <button
              type="button"
              className="mp-button mp-button--small"
              onClick={() => {
                voice.clearError();
                void voice.connect();
              }}
            >
              Try again
            </button>
          )}
          {!isMock && errorView.actions.includes('mock') && (
            <a className="mp-button mp-button--small mp-button--ghost" href={mockModeUrl(window.location.href)}>
              Use typed demo (mock)
            </a>
          )}
          <button type="button" className="mp-button mp-button--small mp-button--ghost" onClick={voice.clearError}>
            Dismiss
          </button>
        </span>
      </div>
    );
  }
  if (toolFailed && !compact) {
    return (
      <p className="mp-error" role="alert">
        That didn&apos;t work here. Try asking another way.
      </p>
    );
  }
  return null;
}

function Suggestions({ voice, state }: { voice: Voice; state: AppState }) {
  return (
    <div className="mp-chips">
      {suggestionsFor(state).map((suggestion) => (
        <button key={suggestion} type="button" className="mp-chip" onClick={() => void voice.send(suggestion)}>
          {suggestion}
        </button>
      ))}
    </div>
  );
}

function MockInput({ voice }: { voice: Voice }) {
  const [text, setText] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    void voice.send(text);
    setText('');
  };
  return (
    <form className="mp-compose" onSubmit={submit}>
      <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Say something to the guide…" aria-label="Message to the guide" />
      <label className={`mp-round mp-round--flat mp-toggle${voice.mockSpeech ? ' mp-round--active' : ''}`} title="Read mock replies aloud with the browser's built-in speech (not GPT-Live)">
        <input type="checkbox" checked={voice.mockSpeech} onChange={(event) => voice.setMockSpeech(event.target.checked)} />
        <IconSpeaker size={18} />
      </label>
      <button type="submit" className="mp-round mp-round--accent" aria-label="Send">
        <IconSend size={18} />
      </button>
    </form>
  );
}

function MicControls({ voice, compact }: { voice: Voice; compact?: boolean }) {
  const connected = voice.status === 'connected';
  if (!connected) {
    const connecting = voice.status === 'connecting';
    return (
      <div className={compact ? 'mp-pill__mic' : 'mp-mic-row'}>
        <button type="button" className={`mp-mic${compact ? ' mp-mic--compact' : ''}`} onClick={() => void voice.connect()} disabled={connecting}>
          <IconMic size={compact ? 18 : 20} />
          {connecting ? 'Connecting…' : compact ? 'Talk' : 'Start talking'}
        </button>
      </div>
    );
  }
  return (
    <div className={compact ? 'mp-pill__mic' : 'mp-mic-row'}>
      <button
        type="button"
        className={`mp-mic${compact ? ' mp-mic--compact' : ''}${voice.muted ? ' mp-mic--muted' : ' mp-mic--live'}`}
        onClick={() => voice.setMuted(!voice.muted)}
        aria-label={voice.muted ? 'Unmute microphone' : 'Mute microphone'}
      >
        {voice.muted ? <IconMicOff size={compact ? 18 : 20} /> : <IconMic size={compact ? 18 : 20} />}
        {!compact && (voice.muted ? 'Muted' : 'Listening')}
      </button>
      <button type="button" className="mp-round mp-round--flat" onClick={() => void voice.disconnect()} aria-label="End conversation" title="End">
        <IconStop size={18} />
      </button>
    </div>
  );
}
