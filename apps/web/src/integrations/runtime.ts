import { summarizeWorld, type VoiceAgentAdapter } from '@memory-palace/shared';
import { SceneController, describeAssetCapabilities } from '@memory-palace/scene-engine/core';
import { GptLiveWebRtcAdapter, MockVoiceAgent, buildContextSnapshot } from '@memory-palace/voice-agent';
import { AppStore } from '../state/app-store';
import { LocalStoragePalaceRepository } from '../state/local-storage-repository';
import { createAgentToolRouter } from './agent-bridge';
import { createContextSync } from './context-sync';

/**
 * Composition root: builds and wires the three modules once.
 *
 *   voice adapter ──tool calls──▶ router ──▶ AppStore (navigation)
 *                                        └─▶ SceneController (visuals)
 *   AppStore location change ──▶ load that room's saved scene into the SceneController
 *   adapter "interrupted"     ──▶ SceneController.cancelPending()
 */

const SCENE_AUTOSAVE_MS = 1500;

export type VoiceMode = 'mock' | 'live';

export interface Runtime {
  store: AppStore;
  scene: SceneController;
  agent: VoiceAgentAdapter;
  mode: VoiceMode;
  dispose(): void;
}

export function resolveVoiceMode(): VoiceMode {
  const fromUrl = new URLSearchParams(window.location.search).get('voice');
  const raw = fromUrl ?? import.meta.env.VITE_VOICE_MODE ?? 'mock';
  return raw === 'live' ? 'live' : 'mock';
}

export async function createRuntime(mode: VoiceMode = resolveVoiceMode()): Promise<Runtime> {
  const repository = new LocalStoragePalaceRepository();
  const scene = new SceneController();
  const initialWorld = await repository.loadWorld();
  const store = new AppStore({ repository, initialWorld, captureScene: () => scene.getSnapshot() });
  const router = createAgentToolRouter(store, scene);

  const contextSnapshot = () =>
    buildContextSnapshot({
      location: store.describeLocation(),
      world: summarizeWorld(store.getState().world),
      scene: scene.describe(),
      assetCapabilities: describeAssetCapabilities(),
    });

  const agent: VoiceAgentAdapter =
    mode === 'live'
      ? new GptLiveWebRtcAdapter({ router, getContext: contextSnapshot })
      : new MockVoiceAgent({
          router,
          getContext: () => ({ location: store.describeLocation(), world: summarizeWorld(store.getState().world) }),
        });

  // Entering a room restores its saved scene; leaving it is auto-saved by the store.
  let roomOnScreen: string | null = null;
  const syncRoomScene = () => {
    const { location, world } = store.getState();
    const roomId = location.view === 'room' ? location.roomId : null;
    if (roomId === roomOnScreen) return;
    roomOnScreen = roomId;
    if (location.view === 'room') {
      const room = world.palaces.find((p) => p.id === location.palaceId)?.rooms.find((r) => r.id === location.roomId);
      if (room) scene.load(room.scene);
    } else {
      scene.cancelPending('left room');
    }
  };
  const unsubscribeStore = store.subscribe(syncRoomScene);

  // Keep the live agent's picture current on navigation, creation, renames and
  // status changes — not on scene edits (no-op for the mock).
  const contextSync = createContextSync({
    subscribe: store.subscribe,
    key: () =>
      buildContextSnapshot({
        location: store.describeLocation(),
        world: summarizeWorld(store.getState().world),
      }),
    snapshot: contextSnapshot,
    push: (note) => agent.pushContext(note),
  });

  const unsubscribeAgent = agent.on((event) => {
    if (event.type === 'interrupted') scene.cancelPending('learner interrupted');
  });

  // Autosave the live scene shortly after it settles (debounced), only while in a room.
  let sceneTimer: ReturnType<typeof setTimeout> | null = null;
  const unsubscribeScene = scene.subscribe(() => {
    if (store.getState().location.view !== 'room') return;
    if (sceneTimer) clearTimeout(sceneTimer);
    sceneTimer = setTimeout(() => store.autosaveScene(), SCENE_AUTOSAVE_MS);
  });

  const onHide = () => {
    if (sceneTimer) clearTimeout(sceneTimer);
    store.autosaveScene(); // capture the latest scene synchronously; localStorage write is sync-ish
    void store.flush();
  };
  window.addEventListener('pagehide', onHide);

  // Dev/demo helper: ?say=Take me to Mathematics|Let's learn multiplication
  // replays phrases through the MOCK agent on load (ignored in live mode).
  const say = new URLSearchParams(window.location.search).get('say');
  if (say && agent.kind === 'mock') {
    void (async () => {
      for (const phrase of say.split('|')) await agent.sendText(phrase);
    })();
  }

  return {
    store,
    scene,
    agent,
    mode,
    dispose() {
      unsubscribeStore();
      contextSync.dispose();
      unsubscribeAgent();
      unsubscribeScene();
      if (sceneTimer) clearTimeout(sceneTimer);
      window.removeEventListener('pagehide', onHide);
      void agent.disconnect();
      scene.dispose();
    },
  };
}
