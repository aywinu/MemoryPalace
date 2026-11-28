import {
  NavigationCommandSchema,
  AssetIdSchema,
  createEmptyScene,
  createId,
  deriveBuildingConfig,
  formatZodError,
  inferTheme,
  normalizeText,
  resolveByName,
  slugify,
  summarizeWorld,
  type ContractError,
  type Location,
  type LocationDescription,
  type NavigationCommand,
  type NavigationResult,
  type PalaceState,
  type RoomState,
  type SceneSnapshot,
  type WorldState,
} from '@memory-palace/shared';

/**
 * AUTHORITATIVE navigation + world-management logic.
 * Pure: (state, command) → (state, result). Taps, voice tool calls and
 * programmatic navigation ALL go through executeNavigation(), so there is
 * exactly one place where "where the user is" changes.
 */

export interface AppState {
  world: WorldState;
  location: Location;
  pendingDeletion?: { action: 'DELETE_PALACE' | 'DELETE_ROOM'; id: string };
}

export interface NavigationDeps {
  now: () => string;
  /** Current on-screen room scene (for "save this as a new room"). */
  captureScene: () => SceneSnapshot;
}

export interface NavigationOutcome {
  state: AppState;
  result: NavigationResult;
}

export function describeLocation(world: WorldState, location: Location): LocationDescription {
  if (location.view === 'world') return { location, label: 'World view (all palaces)' };
  const palace = world.palaces.find((p) => p.id === location.palaceId);
  if (location.view === 'palace') {
    return { location, label: `${palace?.name ?? location.palaceId} Palace (exterior)`, ...(palace ? { palaceName: palace.name } : {}) };
  }
  const room = palace?.rooms.find((r) => r.id === location.roomId);
  return {
    location,
    label: `${palace?.name ?? location.palaceId} Palace › ${room?.title ?? location.roomId} room`,
    ...(palace ? { palaceName: palace.name } : {}),
    ...(room ? { roomTitle: room.title } : {}),
  };
}

/* ── helpers ───────────────────────────────────────────────────────────── */

const palaceCandidates = (world: WorldState) => world.palaces.map((p) => ({ id: p.id, name: p.name, aliases: [p.subject], palace: p }));
const roomCandidates = (palaces: PalaceState[]) =>
  palaces.flatMap((p) => p.rooms.map((r) => ({ id: r.id, name: r.title, aliases: [r.topic, ...r.keyConcepts], room: r, palace: p })));

type Lookup<T> = { ok: true; value: T } | { ok: false; error: ContractError };

function findPalace(world: WorldState, query: string): Lookup<PalaceState> {
  const match = resolveByName(palaceCandidates(world), query);
  if (match.kind === 'match') return { ok: true, value: match.item.palace };
  if (match.kind === 'ambiguous') return { ok: false, error: { code: 'AMBIGUOUS', message: `"${query}" matches several palaces`, candidates: match.candidates.map((c) => c.name) } };
  return { ok: false, error: { code: 'NOT_FOUND', message: `no palace called "${query}"`, candidates: world.palaces.map((p) => p.name) } };
}

function currentPalace(state: AppState): PalaceState | undefined {
  return state.location.view === 'world' ? undefined : state.world.palaces.find((p) => p.id === (state.location as { palaceId: string }).palaceId);
}

function currentRoom(state: AppState): { palace: PalaceState; room: RoomState } | undefined {
  if (state.location.view !== 'room') return undefined;
  const { palaceId, roomId } = state.location;
  const palace = state.world.palaces.find((p) => p.id === palaceId);
  const room = palace?.rooms.find((r) => r.id === roomId);
  return palace && room ? { palace, room } : undefined;
}

/** Room lookup: current palace first, then every palace. */
function findRoom(state: AppState, query: string, palaceQuery?: string): Lookup<{ palace: PalaceState; room: RoomState }> {
  let scope: PalaceState[] | undefined;
  if (palaceQuery) {
    const palace = findPalace(state.world, palaceQuery);
    if (!palace.ok) return palace;
    scope = [palace.value];
  }
  const local = scope ?? (currentPalace(state) ? [currentPalace(state)!] : []);
  if (local.length) {
    const match = resolveByName(roomCandidates(local), query);
    if (match.kind === 'match') return { ok: true, value: { palace: match.item.palace, room: match.item.room } };
    if (match.kind === 'ambiguous') return { ok: false, error: { code: 'AMBIGUOUS', message: `"${query}" matches several rooms`, candidates: match.candidates.map((c) => c.name) } };
    if (scope) return { ok: false, error: { code: 'NOT_FOUND', message: `no room "${query}" in ${scope[0]!.name}`, candidates: scope[0]!.rooms.map((r) => r.title) } };
  }
  const match = resolveByName(roomCandidates(state.world.palaces), query);
  if (match.kind === 'match') return { ok: true, value: { palace: match.item.palace, room: match.item.room } };
  if (match.kind === 'ambiguous') return { ok: false, error: { code: 'AMBIGUOUS', message: `"${query}" matches rooms in several palaces`, candidates: match.candidates.map((c) => `${c.name} (${c.palace.name})`) } };
  return { ok: false, error: { code: 'NOT_FOUND', message: `no room called "${query}"` } };
}

function targetRoom(state: AppState, target?: string): Lookup<{ palace: PalaceState; room: RoomState }> {
  if (target) return findRoom(state, target);
  const current = currentRoom(state);
  return current ? { ok: true, value: current } : { ok: false, error: { code: 'INVALID', message: 'not in a room; give a target room' } };
}

function uniqueId(prefix: string, name: string, taken: Set<string>): string {
  const base = `${prefix}-${slugify(name)}`;
  if (!taken.has(base)) return base;
  for (let i = 2; i < 100; i += 1) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return createId(prefix);
}

function replacePalace(world: WorldState, palace: PalaceState, now: string): WorldState {
  return { ...world, updatedAt: now, palaces: world.palaces.map((p) => (p.id === palace.id ? palace : p)) };
}

function replaceRoom(world: WorldState, room: RoomState, now: string): WorldState {
  const palace = world.palaces.find((p) => p.id === room.palaceId)!;
  return replacePalace(world, { ...palace, updatedAt: now, rooms: palace.rooms.map((r) => (r.id === room.id ? room : r)) }, now);
}

/** Leaving a room auto-saves its scene so the learner finds it as they left it. */
function withSceneSaved(state: AppState, next: Location, deps: NavigationDeps): WorldState {
  const current = currentRoom(state);
  const leaving = current && !(next.view === 'room' && next.roomId === current.room.id);
  if (!leaving) return state.world;
  const now = deps.now();
  return replaceRoom(state.world, { ...current.room, scene: deps.captureScene(), updatedAt: now }, now);
}

/**
 * Copies the live scene into the room being viewed WITHOUT touching its status,
 * summary or location (used by autosave). Returns the same state when nothing
 * changed so callers can skip a save.
 */
export function captureCurrentRoomScene(state: AppState, deps: NavigationDeps): AppState {
  const current = currentRoom(state);
  if (!current) return state;
  const scene = deps.captureScene();
  if (scene.revision === current.room.scene.revision) return state;
  const now = deps.now();
  return { ...state, world: replaceRoom(state.world, { ...current.room, scene, updatedAt: now }, now) };
}

function moveTo(state: AppState, location: Location, deps: NavigationDeps): AppState {
  return { ...state, world: withSceneSaved(state, location, deps), location };
}

/* ── executor ──────────────────────────────────────────────────────────── */

export function executeNavigation(state: AppState, input: unknown, deps: NavigationDeps): NavigationOutcome {
  const parsed = NavigationCommandSchema.safeParse(input);
  if (!parsed.success) {
    const raw = (input ?? {}) as { commandId?: string };
    return fail(state, { commandId: raw.commandId ?? 'unknown', action: 'UNKNOWN' }, { code: 'INVALID', message: formatZodError(parsed.error) });
  }
  return run(state, parsed.data, deps);
}

function ok(state: AppState, command: NavigationCommand, data?: unknown): NavigationOutcome {
  return { state, result: { commandId: command.commandId, action: command.action, ok: true, location: describeLocation(state.world, state.location), ...(data !== undefined ? { data } : {}) } };
}

function fail(state: AppState, command: { commandId: string; action: NavigationResult['action'] }, error: ContractError): NavigationOutcome {
  return { state, result: { commandId: command.commandId, action: command.action, ok: false, location: describeLocation(state.world, state.location), error } };
}

function run(state: AppState, command: NavigationCommand, deps: NavigationDeps): NavigationOutcome {
  switch (command.action) {
    // Round 5: additive world-building cases; pending confirmation is session-only.
    case 'SET_TIME_OF_DAY':
      return ok({ ...state, world: { ...state.world, timeOfDay: command.parameters.preset, updatedAt: deps.now() } }, command);
    case 'CUSTOMIZE_PALACE': case 'MOVE_PALACE': case 'DECORATE_WORLD': {
      const target = command.parameters.target;
      const palace = target ? findPalace(state.world, target) : currentPalace(state) ? { ok: true as const, value: currentPalace(state)! } : null;
      if (!palace) return fail(state, command, { code: 'INVALID', message: 'Give a target palace or open one first' });
      if (!palace.ok) return fail(state, command, palace.error);
      const now = deps.now(); let updated = { ...palace.value, updatedAt: now }, world = state.world;
      if (command.action === 'CUSTOMIZE_PALACE') updated = { ...updated, appearance: { ...updated.appearance, ...command.parameters.appearance } };
      if (command.action === 'MOVE_PALACE') {
        const p = command.parameters;
        if ((p.direction === undefined) === (p.toSlot === undefined)) return fail(state, command, { code: 'INVALID', message: 'Choose direction or toSlot' });
        if (p.toSlot !== undefined) {
          world = { ...world, palaces: world.palaces.map(other => other.id !== updated.id && other.islandIndex === p.toSlot ? { ...other, islandIndex: updated.islandIndex, updatedAt: now } : other) };
          updated = { ...updated, islandIndex: p.toSlot, positionOffset: { x: 0, y: 0, z: 0 } };
        } else {
          const v = updated.positionOffset ?? { x: 0, y: 0, z: 0 };
          updated = { ...updated, positionOffset: { x: Math.max(-40,Math.min(40,v.x+(p.direction==='left'?-3:p.direction==='right'?3:0))), y: Math.max(-10,Math.min(15,v.y+(p.direction==='up'?2:p.direction==='down'?-2:0))), z: Math.max(-40,Math.min(40,v.z+(p.direction==='closer'?3:p.direction==='further'?-3:0))) } };
        }
      }
      if (command.action === 'DECORATE_WORLD') {
        const items = command.parameters.items, existing = updated.decorations ?? [];
        if (items.some(i=>i.assetId && !AssetIdSchema.safeParse(i.assetId).success)) return fail(state, command, { code: 'INVALID', message: 'Unknown catalogue assetId; use search_models for library assets' });
        if ([...existing,...items].reduce((n,i)=>n+i.count,0)>40) return fail(state, command, { code: 'CONFLICT', message: 'At most 40 decorations per palace' });
        updated = { ...updated, decorations: [...existing,...items.map((item,i)=>({ ...item,id: `decoration-${existing.length+i+1}` }))] };
      }
      return ok({ ...state, world: replacePalace(world, updated, now) }, command, { palaceId: updated.id });
    }
    case 'DELETE_PALACE': case 'DELETE_ROOM': {
      const found = command.action === 'DELETE_PALACE' ? findPalace(state.world, command.parameters.target) : findRoom(state, command.parameters.target);
      if (!found.ok) return fail(state, command, found.error);
      const value = found.value, id = 'room' in value ? value.room.id : value.id;
      const name = 'room' in value ? value.room.title : value.name;
      if (!command.parameters.confirm || state.pendingDeletion?.action !== command.action || state.pendingDeletion.id !== id) {
        // Always remember what is pending (a direct confirm=true used to leave nothing pending,
        // so every later confirm failed). Not an error: the agent must ask, then confirm.
        const next = { ...state, pendingDeletion: { action: command.action, id } };
        return ok(next, command, { confirmationRequired: true, target: name, message: `Delete ${name}${command.action==='DELETE_PALACE'?' and all its rooms':''}? This cannot be undone. Ask the learner; if they say yes, call again with confirm=true.` });
      }
      const now = deps.now(); let world = state.world, location = state.location;
      if ('room' in value) {
        world = replacePalace(world, { ...value.palace, rooms: value.palace.rooms.filter(r=>r.id!==id), updatedAt: now }, now);
        if (location.view === 'room' && location.roomId === id) location = { view: 'palace', palaceId: value.palace.id };
      } else {
        world = { ...world, palaces: world.palaces.filter(p=>p.id!==id), updatedAt: now };
        if (location.view !== 'world' && location.palaceId === id) location = { view: 'world' };
      }
      return ok({ world, location }, command, { deletedId: id });
    }

    case 'LIST_PALACES':
      return ok(state, command, summarizeWorld(state.world));

    case 'GET_CURRENT_LOCATION':
      return ok(state, command);

    case 'NAVIGATE_TO_WORLD':
      return ok(moveTo(state, { view: 'world' }, deps), command);

    case 'NAVIGATE_BACK': {
      const location = state.location;
      const next: Location = location.view === 'room' ? { view: 'palace', palaceId: location.palaceId } : { view: 'world' };
      return ok(moveTo(state, next, deps), command);
    }

    case 'SELECT_PALACE': {
      const palace = findPalace(state.world, command.parameters.target);
      if (!palace.ok) return fail(state, command, palace.error);
      return ok(moveTo(state, { view: 'palace', palaceId: palace.value.id }, deps), command, { palaceId: palace.value.id, rooms: palace.value.rooms.map((r) => r.title) });
    }

    case 'CREATE_PALACE': {
      const p = command.parameters;
      const now = deps.now();
      const existing = resolveByName(palaceCandidates(state.world), p.name);
      if (existing.kind === 'match' && normalizeText(existing.item.name) === normalizeText(p.name)) {
        return fail(state, command, { code: 'CONFLICT', message: `a palace called "${existing.item.name}" already exists`, candidates: [existing.item.name] });
      }
      if (state.world.palaces.length >= 64) return fail(state, command, { code: 'CONFLICT', message: 'palace limit reached (64)' });
      const palace: PalaceState = {
        id: uniqueId('palace', p.name, new Set(state.world.palaces.map((x) => x.id))),
        name: p.name,
        subject: p.subject ?? p.name,
        theme: p.theme ?? inferTheme(`${p.subject ?? ''} ${p.name}`),
        islandIndex: Array.from({ length: 64 }, (_, i) => i).find(i => !state.world.palaces.some(p => p.islandIndex === i)) ?? 0,
        ...(p.appearance ? { appearance: p.appearance } : {}),
        rooms: [],
        createdAt: now,
        updatedAt: now,
      };
      const world = { ...state.world, updatedAt: now, palaces: [...state.world.palaces, palace] };
      const next: AppState = p.enterPalace ? moveTo({ ...state, world }, { view: 'palace', palaceId: palace.id }, deps) : { ...state, world };
      return ok(next, command, { palaceId: palace.id, theme: palace.theme });
    }

    case 'RENAME_PALACE': {
      const palace = command.parameters.target ? findPalace(state.world, command.parameters.target) : currentPalace(state) ? { ok: true as const, value: currentPalace(state)! } : null;
      if (!palace) return fail(state, command, { code: 'INVALID', message: 'not in a palace; give a target palace' });
      if (!palace.ok) return fail(state, command, palace.error);
      const now = deps.now();
      return ok({ ...state, world: replacePalace(state.world, { ...palace.value, name: command.parameters.newName, updatedAt: now }, now) }, command, { palaceId: palace.value.id });
    }

    case 'LIST_ROOMS': {
      const palace = command.parameters.palace ? findPalace(state.world, command.parameters.palace) : currentPalace(state) ? { ok: true as const, value: currentPalace(state)! } : null;
      if (!palace) return fail(state, command, { code: 'INVALID', message: 'not in a palace; say which palace' });
      if (!palace.ok) return fail(state, command, palace.error);
      return ok(state, command, { palaceId: palace.value.id, rooms: palace.value.rooms.map((r) => ({ id: r.id, title: r.title, status: r.status })) });
    }

    case 'CREATE_ROOM': {
      const p = command.parameters;
      const palace = p.palace ? findPalace(state.world, p.palace) : currentPalace(state) ? { ok: true as const, value: currentPalace(state)! } : null;
      if (!palace) return fail(state, command, { code: 'INVALID', message: 'which palace? open a palace first or pass `palace`' });
      if (!palace.ok) return fail(state, command, palace.error);
      if (palace.value.rooms.length >= 64) return fail(state, command, { code: 'CONFLICT', message: 'room limit reached (64)' });
      const now = deps.now();
      const allRoomIds = new Set(state.world.palaces.flatMap((x) => x.rooms.map((r) => r.id)));
      const room: RoomState = {
        id: uniqueId('room', p.title, allRoomIds),
        palaceId: palace.value.id,
        title: p.title,
        topic: p.topic ?? p.title,
        summary: p.summary ?? '',
        keyConcepts: p.keyConcepts ?? [],
        status: p.captureCurrentScene ? 'in_progress' : 'new',
        scene: p.captureCurrentScene ? deps.captureScene() : createEmptyScene(),
        education: { subject: palace.value.subject },
        createdAt: now,
        updatedAt: now,
      };
      const before = deriveBuildingConfig(palace.value).growthLevel;
      const updatedPalace = { ...palace.value, rooms: [...palace.value.rooms, room], updatedAt: now };
      const world = replacePalace(state.world, updatedPalace, now);
      const next = p.enterRoom ? moveTo({ ...state, world }, { view: 'room', palaceId: palace.value.id, roomId: room.id }, deps) : { ...state, world };
      return ok(next, command, { roomId: room.id, palaceId: palace.value.id, growthLevel: { before, after: deriveBuildingConfig(updatedPalace).growthLevel } });
    }

    case 'SELECT_ROOM': {
      const found = findRoom(state, command.parameters.target, command.parameters.palace);
      if (!found.ok) return fail(state, command, found.error);
      const { palace, room } = found.value;
      return ok(moveTo(state, { view: 'room', palaceId: palace.id, roomId: room.id }, deps), command, { roomId: room.id, palaceId: palace.id, topic: room.topic, summary: room.summary });
    }

    case 'RENAME_ROOM': {
      const found = targetRoom(state, command.parameters.target);
      if (!found.ok) return fail(state, command, found.error);
      const now = deps.now();
      return ok({ ...state, world: replaceRoom(state.world, { ...found.value.room, title: command.parameters.newName, updatedAt: now }, now) }, command, { roomId: found.value.room.id });
    }

    case 'SET_ROOM_STATUS': {
      const found = targetRoom(state, command.parameters.target);
      if (!found.ok) return fail(state, command, found.error);
      const now = deps.now();
      return ok({ ...state, world: replaceRoom(state.world, { ...found.value.room, status: command.parameters.status, updatedAt: now }, now) }, command, { roomId: found.value.room.id });
    }

    case 'SAVE_ROOM_PROGRESS': {
      const p = command.parameters;
      const found = targetRoom(state, p.target);
      if (!found.ok) return fail(state, command, found.error);
      const now = deps.now();
      const room: RoomState = {
        ...found.value.room,
        ...(p.summary !== undefined ? { summary: p.summary } : {}),
        ...(p.keyConcepts ? { keyConcepts: p.keyConcepts } : {}),
        ...(p.captureCurrentScene && currentRoom(state)?.room.id === found.value.room.id ? { scene: deps.captureScene() } : {}),
        status: found.value.room.status === 'new' ? 'in_progress' : found.value.room.status,
        updatedAt: now,
      };
      return ok({ ...state, world: replaceRoom(state.world, room, now) }, command, { roomId: room.id });
    }

    case 'FIND_KNOWLEDGE': {
      const query = normalizeText(command.parameters.query);
      const tokens = query.split(' ').filter((t) => t.length > 2);
      const hits = state.world.palaces
        .flatMap((palace) =>
          palace.rooms.map((room) => {
            const haystack = normalizeText([room.title, room.topic, room.summary, ...room.keyConcepts].join(' '));
            const words = haystack.split(' ');
            const score = (haystack.includes(query) ? 3 : 0) + tokens.filter((t) => words.some((w) => w.startsWith(t.slice(0, Math.max(4, t.length - 2))))).length;
            return { palaceId: palace.id, palaceName: palace.name, roomId: room.id, roomTitle: room.title, score };
          }),
        )
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);
      return ok(state, command, { hits });
    }
  }
}
