import {
  RepositoryError,
  WorldStateSchema,
  createSeedWorld,
  type PalaceRepository,
  type PalaceState,
  type RoomState,
  type SceneSnapshot,
  type WorldState,
} from '@memory-palace/shared';

/**
 * Browser persistence for the single demo user. Survives reloads on the
 * same device/browser only — no accounts, no cloud sync (docs/ZIHAO.md §9).
 * Corrupt or outdated data falls back to the seed world instead of crashing.
 */

export const STORAGE_KEY = 'memory-palace:world:v1';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

function defaultStorage(): KeyValueStorage {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* Safari private mode / disabled storage */
  }
  return memoryStorage();
}

export class LocalStoragePalaceRepository implements PalaceRepository {
  constructor(private readonly storage: KeyValueStorage = defaultStorage()) {}

  async loadWorld(): Promise<WorldState> {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = WorldStateSchema.safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
        console.warn('[persistence] stored world failed validation; using seed', parsed.error.issues.slice(0, 3));
      } catch {
        console.warn('[persistence] stored world is not JSON; using seed');
      }
    }
    return createSeedWorld();
  }

  async saveWorld(world: WorldState): Promise<void> {
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(world));
    } catch (error) {
      // Rethrown so AppStore can show "not saved"; callers that ignore it keep the old behaviour.
      console.warn('[persistence] could not save (quota or private mode)', error);
      throw error;
    }
  }

  async listPalaces(): Promise<PalaceState[]> {
    return (await this.loadWorld()).palaces;
  }

  async createPalace(palace: PalaceState): Promise<PalaceState> {
    const world = await this.loadWorld();
    if (world.palaces.some((p) => p.id === palace.id)) throw new RepositoryError('CONFLICT', `palace ${palace.id} exists`);
    await this.saveWorld({ ...world, palaces: [...world.palaces, palace], updatedAt: new Date().toISOString() });
    return palace;
  }

  async updatePalace(palaceId: string, patch: Partial<Pick<PalaceState, 'name' | 'subject' | 'theme'>>): Promise<PalaceState> {
    const world = await this.loadWorld();
    const palace = world.palaces.find((p) => p.id === palaceId);
    if (!palace) throw new RepositoryError('NOT_FOUND', `palace ${palaceId} not found`);
    const updated = { ...palace, ...patch, updatedAt: new Date().toISOString() };
    await this.saveWorld({ ...world, palaces: world.palaces.map((p) => (p.id === palaceId ? updated : p)) });
    return updated;
  }

  async deletePalace(palaceId: string): Promise<void> {
    const world = await this.loadWorld();
    await this.saveWorld({ ...world, palaces: world.palaces.filter((p) => p.id !== palaceId) });
  }

  async listRooms(palaceId: string): Promise<RoomState[]> {
    const palace = (await this.loadWorld()).palaces.find((p) => p.id === palaceId);
    if (!palace) throw new RepositoryError('NOT_FOUND', `palace ${palaceId} not found`);
    return palace.rooms;
  }

  async createRoom(room: RoomState): Promise<RoomState> {
    const world = await this.loadWorld();
    const palace = world.palaces.find((p) => p.id === room.palaceId);
    if (!palace) throw new RepositoryError('NOT_FOUND', `palace ${room.palaceId} not found`);
    await this.saveWorld({ ...world, palaces: world.palaces.map((p) => (p.id === palace.id ? { ...p, rooms: [...p.rooms, room] } : p)) });
    return room;
  }

  async updateRoom(roomId: string, patch: Partial<Pick<RoomState, 'title' | 'topic' | 'summary' | 'keyConcepts' | 'status'>>): Promise<RoomState> {
    return this.patchRoom(roomId, patch);
  }

  async saveRoomScene(roomId: string, scene: SceneSnapshot): Promise<RoomState> {
    return this.patchRoom(roomId, { scene });
  }

  async reset(): Promise<WorldState> {
    this.storage.removeItem(STORAGE_KEY);
    const world = createSeedWorld();
    await this.saveWorld(world);
    return world;
  }

  private async patchRoom(roomId: string, patch: Partial<RoomState>): Promise<RoomState> {
    const world = await this.loadWorld();
    let updated: RoomState | undefined;
    const palaces = world.palaces.map((p) => ({
      ...p,
      rooms: p.rooms.map((r) => (r.id === roomId ? (updated = { ...r, ...patch, updatedAt: new Date().toISOString() }) : r)),
    }));
    if (!updated) throw new RepositoryError('NOT_FOUND', `room ${roomId} not found`);
    await this.saveWorld({ ...world, palaces });
    return updated;
  }
}
