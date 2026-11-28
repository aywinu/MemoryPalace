import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { VoiceAgentAdapter } from '@memory-palace/shared';
import type { useVoiceAgent } from '../hooks/useVoiceAgent';
import type { AppState } from '../state/navigation';
import { describeVoiceError, mockModeUrl } from '../integrations/voice-errors';

type Voice = ReturnType<typeof useVoiceAgent>;

function suggestionsFor(state: AppState): string[] {
  const { location } = state;
  if (location.view === 'world') {
    return ['Take me to Mathematics', 'Where did we learn about exponential growth?', 'I want to start learning Biology. Create a new palace for it.'];
  }
  if (location.view === 'palace') {
    const byPalace: Record<string, string[]> = {
      'palace-mathematics': ["Let's learn multiplication"],
      'palace-physics': ['Why do objects fall?'],
      'palace-computer-science': ["What's the difference between TCP and UDP?"],
    };
    return [...(byPalace[location.palaceId] ?? []), 'Create a room for practice', 'Take me back outside'];
  }
  const byRoom: Record<string, string[]> = {
    'room-multiplication': ['Explain multiplication', 'Wait, show me only two baskets', 'Why are there twelve?', 'Show me another example', 'Save this as a new room'],
    'room-gravity': ['Why do objects fall?', 'What if there was no gravity?'],
    'room-computer-networks': ['TCP vs UDP?'],
  };
  return [...(byRoom[location.roomId] ?? ['Explain multiplication']), 'Go back', 'Take me back outside'];
}

export function AgentDock({ agent, voice, state }: { agent: VoiceAgentAdapter; voice: Voice; state: AppState }) {
  const [text, setText] = useState('');
  const [expanded, setExpanded] = useState(true);
  const list = useRef<HTMLOListElement>(null);
  const isMock = agent.kind === 'mock';
  const connected = voice.status === 'connected';

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [voice.transcript]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    void voice.send(text);
    setText('');
  };

  const recent = voice.transcript.slice(-8);
  const toolFailed = voice.lastTool && !voice.lastTool.ok;
  const errorView = voice.error ? describeVoiceError(voice.error) : null;

  return (
    <section className={`mp-dock${expanded ? '' : ' mp-dock--collapsed'}`} aria-label="Palace guide">
      <header className="mp-dock__header">
        <span className={`mp-badge ${isMock ? 'mp-badge--mock' : 'mp-badge--live'}`} title={agent.label}>
          {isMock ? 'MOCK AGENT' : 'GPT-Live'}
        </span>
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
          <ol className="mp-transcript" ref={list} aria-live="polite">
            {recent.length === 0 && (
              <li className="mp-transcript__empty">{isMock ? 'Type or tap a suggestion. The mock understands a few demo phrases.' : 'Tap the microphone and talk to your guide.'}</li>
            )}
            {recent.map((item) => (
              <li key={item.id} className={`mp-bubble mp-bubble--${item.role}${item.final ? '' : ' mp-bubble--partial'}`}>
                {item.text}
              </li>
            ))}
          </ol>

          {errorView ? (
            <div className="mp-error mp-error--box" role="alert" title={errorView.detail}>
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
          ) : (
            toolFailed && (
              <p className="mp-error" role="alert">
                That didn&apos;t work here. Try asking another way.
              </p>
            )
          )}

          {isMock && (
            <div className="mp-chips">
              {suggestionsFor(state).map((suggestion) => (
                <button key={suggestion} type="button" className="mp-chip" onClick={() => void voice.send(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {isMock ? (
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
      ) : (
        <div className="mp-input mp-input--voice">
          {!connected ? (
            <button type="button" className="mp-mic" onClick={() => void voice.connect()} disabled={voice.status === 'connecting'}>
              {voice.status === 'connecting' ? 'Connecting…' : '🎙 Start talking'}
            </button>
          ) : (
            <>
              <button type="button" className={`mp-mic${voice.muted ? ' mp-mic--muted' : ' mp-mic--live'}`} onClick={() => voice.setMuted(!voice.muted)}>
                {voice.muted ? '🔇 Muted' : '🎙 Listening'}
              </button>
              <button type="button" className="mp-button mp-button--ghost" onClick={() => void voice.disconnect()}>
                End
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
