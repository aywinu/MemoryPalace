import type { AgentToolRouter, SceneCommandExecutor, SceneCommandResult } from '@memory-palace/shared';
import type { AppStore } from '../state/app-store';

/**
 * Implements the AgentToolRouter contract: the voice agent's ONLY door into
 * the app. Navigation → AppStore (authoritative). Scene → SceneController,
 * and only while a room is on screen.
 */
export function createAgentToolRouter(store: AppStore, scene: SceneCommandExecutor): AgentToolRouter {
  return {
    navigate: (command) => store.dispatch(command, 'voice'),
    scene: (command): SceneCommandResult => {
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
      return scene.execute(command);
    },
    describeScene: () => scene.describe(),
  };
}
