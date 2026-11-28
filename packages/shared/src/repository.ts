import type { WorldState } from './world-schema';
import type { PalaceState } from './palace-schema';
import type { RoomState } from './room-schema';
import type { SceneSnapshot } from './scene-schema';

/**
 * Storage-independent persistence contract.
 *
 * Implementations:
 *  - apps/web/src/state/local-storage-repository.ts  (used by the app today, browser only)
 *  - apps/server/src/repositories/in-memory-palace-repository.ts (server, resets on restart)
 * Future: a D1 / SQLite implementation (see docs/DEPLOYMENT.md).
 *
 * All methods are async so a network/database backend can be dropped in
 * without changing callers.
 */
export interface PalaceRepository {
  loadWorld(): Promise<WorldState>;
  saveWorld(world: WorldState): Promise<void>;

  listPalaces(): Promise<PalaceState[]>;
  createPalace(palace: PalaceState): Promise<PalaceState>;
  updatePalace(palaceId: string, patch: Partial<Pick<PalaceState, 'name' | 'subject' | 'theme'>>): Promise<PalaceState>;
  deletePalace(palaceId: string): Promise<void>;

  listRooms(palaceId: string): Promise<RoomState[]>;
  createRoom(room: RoomState): Promise<RoomState>;
  updateRoom(
    roomId: string,
    patch: Partial<Pick<RoomState, 'title' | 'topic' | 'summary' | 'keyConcepts' | 'status'>>,
  ): Promise<RoomState>;
  saveRoomScene(roomId: string, scene: SceneSnapshot): Promise<RoomState>;

  /** Clears everything and restores the seed world (demo reset). */
  reset(): Promise<WorldState>;
}

export class RepositoryError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'INVALID' | 'CONFLICT',
    message: string,
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}
