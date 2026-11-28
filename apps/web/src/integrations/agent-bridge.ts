import { loadModelLibrary, searchModels } from '@memory-palace/scene-engine/core';
import type { AgentToolRouter, SceneCommandExecutor, SceneCommandResult } from '@memory-palace/shared';
import type { AppStore } from '../state/app-store';

/**
 * Implements the AgentToolRouter contract: the voice agent's ONLY door into
 * the app. Navigation → AppStore (authoritative). Scene → SceneController,
 * and only while a room is on screen.
 */
export function createAgentToolRouter(store: AppStore, scene: SceneCommandExecutor): AgentToolRouter {
  return {
    camera: (request) => store.requestCamera(request),
    searchModels: async (query, limit) => searchModels(await loadModelLibrary(), query, limit),
    navigate: async (command) => {
      if (command.action === 'DECORATE_WORLD') {
        const library = await loadModelLibrary();
        const missing = command.parameters.items.find(i=>i.modelKey && !library.some(e=>e.key===i.modelKey));
        if (missing) return { commandId: command.commandId, action: command.action, ok: false, location: store.describeLocation(), error: { code: 'NOT_FOUND' as const, message: `Unknown modelKey ${missing.modelKey}; search_models first` } };
      }
      return store.dispatch(command, 'voice');
    },
    scene: async (command): Promise<SceneCommandResult> => {
      if (store.getState().location.view !== 'room') {
        return {
          commandId: command.commandId,
          action: command.action,
          status: 'rejected',
          affectedIds: [],
          revision: scene.getSnapshot().revision,
          error: { code: 'CONFLICT', message: 'no room is open; call select_room (or create_room) first' },
        };
      }
      if ((command.action === 'SPAWN_MODEL' || command.action === 'BUILD_DIAGRAM')) {
        const before = store.getState().location;
        await loadModelLibrary();
        const after = store.getState().location;
        if (after.view !== 'room' || before.view !== 'room' || after.roomId !== before.roomId) {
          return { commandId: command.commandId, action: command.action, status: 'rejected', affectedIds: [], revision: scene.getSnapshot().revision, error: { code: 'CANCELLED', message: 'Room changed while the model library loaded' } };
        }
      }
      return scene.execute(command);
    },
    describeScene: () => scene.describe(),
  };
}
