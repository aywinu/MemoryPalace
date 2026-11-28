import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { VoiceAgentAdapter } from '@memory-palace/shared';
import type { useVoiceAgent } from '../hooks/useVoiceAgent';
import type { AppState } from '../state/navigation';

type Voice = ReturnType<typeof useVoiceAgent>;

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

          {(voice.error || toolFailed) && (
            <p className="mp-error" role="alert">
              {voice.error ?? `Tool ${voice.lastTool?.name} failed`}
            </p>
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
