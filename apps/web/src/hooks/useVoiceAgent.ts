import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToolCallOutcome, VoiceAgentAdapter, VoiceAgentStatus } from '@memory-palace/shared';

export interface TranscriptItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  final: boolean;
}

const MAX_ITEMS = 40;

/**
 * React view of a VoiceAgentAdapter: status, streaming transcript, tool log.
 * Optional browser text-to-speech for the MOCK agent only (clearly labelled),
 * so the mock demo is audible without pretending to be GPT-Live.
 */
export function useVoiceAgent(agent: VoiceAgentAdapter) {
  const [status, setStatus] = useState<VoiceAgentStatus>(agent.status);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [lastTool, setLastTool] = useState<ToolCallOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [muted, setMutedState] = useState(false);
  const [mockSpeech, setMockSpeech] = useState(false);
  const mockSpeechRef = useRef(mockSpeech);
  mockSpeechRef.current = mockSpeech;

  useEffect(() => {
    return agent.on((event) => {
      switch (event.type) {
        case 'status':
          setStatus(event.status);
          if (event.status === 'connected') setError(null);
          break;
        case 'transcript':
          setTranscript((items) => {
            const index = items.findIndex((item) => item.id === event.itemId);
            if (index === -1) {
              if (!event.delta && event.final) return items;
              return [...items, { id: event.itemId, role: event.role, text: event.delta, final: event.final }].slice(-MAX_ITEMS);
            }
            const next = items.slice();
            const current = next[index]!;
            next[index] = { ...current, text: current.text + event.delta, final: event.final };
            return next;
          });
          if (agent.kind === 'mock' && event.role === 'assistant' && event.final && mockSpeechRef.current && 'speechSynthesis' in window) {
            window.speechSynthesis.speak(new SpeechSynthesisUtterance(event.delta.replace(/^\(Mock agent\)\s*/, '')));
          }
          break;
        case 'speaking':
          setSpeaking(event.speaking);
          break;
        case 'interrupted':
          if ('speechSynthesis' in window) window.speechSynthesis.cancel();
          break;
        case 'tool':
          setLastTool(event.outcome);
          break;
        case 'error':
          setError(event.message);
          break;
      }
    });
  }, [agent]);

  const send = useCallback(
    async (text: string) => {
      try {
        await agent.sendText(text);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : String(reason));
      }
    },
    [agent],
  );

  const connect = useCallback(async () => {
    try {
      await agent.connect();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [agent]);

  const disconnect = useCallback(() => agent.disconnect(), [agent]);

  const setMuted = useCallback(
    (value: boolean) => {
      agent.setMuted(value);
      setMutedState(value);
    },
    [agent],
  );

  return { status, transcript, speaking, lastTool, error, muted, setMuted, send, connect, disconnect, mockSpeech, setMockSpeech, clearError: () => setError(null) };
}
