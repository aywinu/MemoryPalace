import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { VoiceAgentAdapter } from '@memory-palace/shared';
import type { useVoiceAgent } from '../hooks/useVoiceAgent';
import { PHONE_LANDSCAPE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import type { AppState } from '../state/navigation';
import { describeVoiceError, mockModeUrl } from '../integrations/voice-errors';

type Voice = ReturnType<typeof useVoiceAgent>;

interface DockProps {
  agent: VoiceAgentAdapter;
  voice: Voice;
  state: AppState;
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

/**
 * The guide UI. Portrait/desktop: the full dock. Phone in landscape: a small
 * voice pill + one-line caption, with the full conversation in a side drawer
 * on demand, so the 3D scene keeps almost the whole screen.
 */
export function AgentDock(props: DockProps) {
  const compact = useMediaQuery(PHONE_LANDSCAPE_QUERY);
  return compact ? <CompactDock {...props} /> : <FullDock {...props} />;
}

/* ── full dock (portrait, desktop) ─────────────────────────────────────── */

function FullDock({ agent, voice, state }: DockProps) {
  const [expanded, setExpanded] = useState(true);
  const isMock = agent.kind === 'mock';

  return (
    <section className={`mp-dock${expanded ? '' : ' mp-dock--collapsed'}`} aria-label="Palace guide">
      <header className="mp-dock__header">
        <ModeBadge isMock={isMock} label={agent.label} />
        <span className="mp-dock__status">
          {voice.speaking ? <span className="mp-wave" aria-label="Speaking">●●●</span> : null}
          {isMock ? 'Scripted demo — not GPT-Live' : voice.status}
        </span>
        <button type="button" className="mp-icon-button mp-icon-button--quiet" onClick={() => setExpanded((v) => !v)} aria-label={expanded ? 'Collapse' : 'Expand'}>
          {expanded ? '▾' : '▴'}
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

function CompactDock({ agent, voice, state }: DockProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isMock = agent.kind === 'mock';
  const caption = useCaption(voice);
  const status = isMock ? 'Demo' : voice.speaking ? 'Speaking' : voice.status === 'connected' ? (voice.muted ? 'Muted' : 'Listening') : voice.status === 'connecting' ? 'Connecting…' : null;

  return (
    <>
      {caption && (
        <p className={`mp-caption${caption.partial ? ' mp-caption--partial' : ''}${drawerOpen ? ' mp-caption--beside-drawer' : ''}`} aria-live="polite">
          {caption.text}
        </p>
      )}

      {!drawerOpen && (
        <div className="mp-toast-slot">
          <ErrorNotice voice={voice} isMock={isMock} compact />
        </div>
      )}

      <section className="mp-pill" aria-label="Palace guide">
        <ModeBadge isMock={isMock} label={agent.label} short />
        {status && (
          <span className="mp-pill__status">
            {voice.speaking && <span className="mp-wave" aria-hidden>●●●</span>}
            {status}
          </span>
        )}
        {!isMock && <MicControls voice={voice} compact />}
        <button
          type="button"
          className="mp-icon-button mp-pill__chat"
          onClick={() => setDrawerOpen((v) => !v)}
          aria-expanded={drawerOpen}
          aria-label={drawerOpen ? 'Hide conversation' : 'Show conversation'}
        >
          {drawerOpen ? '✕' : '💬'}
        </button>
      </section>

      {drawerOpen && (
        <aside className="mp-drawer glass" aria-label="Conversation">
          <header className="mp-dock__header">
            <ModeBadge isMock={isMock} label={agent.label} />
            <span className="mp-dock__status">{isMock ? 'Scripted demo — not GPT-Live' : voice.status}</span>
            <button type="button" className="mp-icon-button mp-icon-button--quiet" onClick={() => setDrawerOpen(false)} aria-label="Hide conversation">
              ✕
            </button>
          </header>
          <Transcript voice={voice} isMock={isMock} limit={40} grow />
          <ErrorNotice voice={voice} isMock={isMock} />
          {isMock && <Suggestions voice={voice} state={state} />}
          {isMock && <MockInput voice={voice} />}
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
      <div className={`mp-error mp-error--box${compact ? ' mp-error--toast' : ''}`} role="alert" title={errorView.detail}>
        <strong>{errorView.title}</strong>
        <span>{errorView.hint}</span>
        <span className="mp-error__actions">
          {!isMock && !connected && voice.status !== 'connecting' && errorView.actions.includes('retry') && (
            <button
              type="button"
              className="mp-button mp-button--ghost"
              onClick={() => {
                voice.clearError();
                void voice.connect();
              }}
            >
              Try again
            </button>
          )}
          {!isMock && errorView.actions.includes('mock') && (
            <a className="mp-button mp-button--ghost" href={mockModeUrl(window.location.href)}>
              Use typed demo (mock)
            </a>
          )}
          <button type="button" className="mp-button mp-button--ghost" onClick={voice.clearError}>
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
    <form className="mp-input" onSubmit={submit}>
      <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Say something to the guide…" aria-label="Message to the guide" />
      <button type="submit" className="mp-button">
        Send
      </button>
      <label className="mp-toggle" title="Read mock replies aloud with the browser's built-in speech (not GPT-Live)">
        <input type="checkbox" checked={voice.mockSpeech} onChange={(event) => voice.setMockSpeech(event.target.checked)} />
        🔈
      </label>
    </form>
  );
}

function MicControls({ voice, compact }: { voice: Voice; compact?: boolean }) {
  const connected = voice.status === 'connected';
  if (!connected) {
    return (
      <div className={compact ? 'mp-pill__mic' : 'mp-input mp-input--voice'}>
        <button type="button" className={`mp-mic${compact ? ' mp-mic--compact' : ''}`} onClick={() => void voice.connect()} disabled={voice.status === 'connecting'}>
          {voice.status === 'connecting' ? '…' : compact ? '🎙 Talk' : '🎙 Start talking'}
        </button>
      </div>
    );
  }
  return (
    <div className={compact ? 'mp-pill__mic' : 'mp-input mp-input--voice'}>
      <button
        type="button"
        className={`mp-mic${compact ? ' mp-mic--compact' : ''}${voice.muted ? ' mp-mic--muted' : ' mp-mic--live'}`}
        onClick={() => voice.setMuted(!voice.muted)}
        aria-label={voice.muted ? 'Unmute microphone' : 'Mute microphone'}
      >
        {compact ? (voice.muted ? '🔇' : '🎙') : voice.muted ? '🔇 Muted' : '🎙 Listening'}
      </button>
      <button type="button" className="mp-button mp-button--ghost" onClick={() => void voice.disconnect()}>
        End
      </button>
    </div>
  );
}
