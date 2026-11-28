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
 * Development repository: lives in process memory, resets on restart.
 * The web app currently persists in localStorage; this exists so the server
 * contract (/api/world) is ready when cross-device persistence is wanted.
 */
export class InMemoryPalaceRepository implements PalaceRepository {
  private world: WorldState;

  constructor(initial: WorldState = createSeedWorld()) {
    this.world = structuredClone(initial);
  }

  async loadWorld(): Promise<WorldState> {
    return structuredClone(this.world);
  }

  async saveWorld(world: WorldState): Promise<void> {
    this.world = structuredClone(WorldStateSchema.parse(world));
  }

  async listPalaces(): Promise<PalaceState[]> {
    return structuredClone(this.world.palaces);
  }

  async createPalace(palace: PalaceState): Promise<PalaceState> {
    if (this.world.palaces.some((existing) => existing.id === palace.id)) throw new RepositoryError('CONFLICT', `palace ${palace.id} exists`);
    this.world = { ...this.world, palaces: [...this.world.palaces, palace], updatedAt: new Date().toISOString() };
    return structuredClone(palace);
  }

  async updatePalace(palaceId: string, patch: Partial<Pick<PalaceState, 'name' | 'subject' | 'theme'>>): Promise<PalaceState> {
    const palace = this.findPalace(palaceId);
    const updated = { ...palace, ...patch, updatedAt: new Date().toISOString() };
    this.replacePalace(updated);
    return structuredClone(updated);
  }

  async deletePalace(palaceId: string): Promise<void> {
    this.findPalace(palaceId);
    this.world = { ...this.world, palaces: this.world.palaces.filter((palace) => palace.id !== palaceId) };
  }

  async listRooms(palaceId: string): Promise<RoomState[]> {
    return structuredClone(this.findPalace(palaceId).rooms);
  }

  async createRoom(room: RoomState): Promise<RoomState> {
    const palace = this.findPalace(room.palaceId);
    if (palace.rooms.some((existing) => existing.id === room.id)) throw new RepositoryError('CONFLICT', `room ${room.id} exists`);
    this.replacePalace({ ...palace, rooms: [...palace.rooms, room] });
    return structuredClone(room);
  }

  async updateRoom(roomId: string, patch: Partial<Pick<RoomState, 'title' | 'topic' | 'summary' | 'keyConcepts' | 'status'>>): Promise<RoomState> {
    return this.patchRoom(roomId, patch);
  }

  async saveRoomScene(roomId: string, scene: SceneSnapshot): Promise<RoomState> {
    return this.patchRoom(roomId, { scene });
  }

  async reset(): Promise<WorldState> {
    this.world = createSeedWorld();
    return this.loadWorld();
  }

  private findPalace(palaceId: string): PalaceState {
    const palace = this.world.palaces.find((candidate) => candidate.id === palaceId);
    if (!palace) throw new RepositoryError('NOT_FOUND', `palace ${palaceId} not found`);
    return palace;
  }

  private replacePalace(palace: PalaceState): void {
    this.world = {
      ...this.world,
      palaces: this.world.palaces.map((candidate) => (candidate.id === palace.id ? palace : candidate)),
      updatedAt: new Date().toISOString(),
    };
  }

  private patchRoom(roomId: string, patch: Partial<RoomState>): RoomState {
    const palace = this.world.palaces.find((candidate) => candidate.rooms.some((room) => room.id === roomId));
    if (!palace) throw new RepositoryError('NOT_FOUND', `room ${roomId} not found`);
    const now = new Date().toISOString();
    let updated!: RoomState;
    const rooms = palace.rooms.map((room) => (room.id === roomId ? (updated = { ...room, ...patch, updatedAt: now }) : room));
    this.replacePalace({ ...palace, rooms });
    return structuredClone(updated);
  }
}
