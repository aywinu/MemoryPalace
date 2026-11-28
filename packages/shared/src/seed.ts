import { createEmptyScene } from './scene-schema';
import type { RoomState, RoomStatus } from './room-schema';
import type { PalaceState, ThemeId } from './palace-schema';
import type { WorldState } from './world-schema';

/**
 * The demo world: three palaces, a few rooms each. Deterministic ids so docs,
 * tests and the mock agent can reference them ("palace-mathematics",
 * "room-multiplication"…).
 */

function room(palaceId: string, slug: string, title: string, topic: string, status: RoomStatus, now: string, keyConcepts: string[] = []): RoomState {
  return {
    id: `room-${slug}`,
    palaceId,
    title,
    topic,
    summary: '',
    keyConcepts,
    status,
    scene: createEmptyScene(),
    education: {},
    createdAt: now,
    updatedAt: now,
  };
}

function palace(slug: string, name: string, subject: string, theme: ThemeId, islandIndex: number, rooms: RoomState[], now: string): PalaceState {
  return { id: `palace-${slug}`, name, subject, theme, islandIndex, rooms, createdAt: now, updatedAt: now };
}

export const DEMO_OWNER_ID = 'demo-user';

export function createSeedWorld(now: string = new Date().toISOString()): WorldState {
  const math = 'palace-mathematics';
  const physics = 'palace-physics';
  const cs = 'palace-computer-science';
  return {
    schemaVersion: 1,
    ownerId: DEMO_OWNER_ID,
    updatedAt: now,
    palaces: [
      palace('mathematics', 'Mathematics', 'Mathematics', 'mathematics', 0, [
        room(math, 'addition', 'Addition', 'Adding whole numbers', 'completed', now, ['sum', 'counting on']),
        room(math, 'multiplication', 'Multiplication', 'Multiplication as repeated addition', 'in_progress', now, ['groups', 'repeated addition']),
        room(math, 'fractions', 'Fractions', 'Parts of a whole', 'new', now),
        room(math, 'exponential-functions', 'Exponential Functions', 'Exponential growth', 'new', now, ['exponential growth', 'doubling']),
      ], now),
      palace('physics', 'Physics', 'Physics', 'physics', 1, [
        room(physics, 'gravity', 'Gravity', 'Why objects fall', 'in_progress', now, ['gravity', 'falling', 'weight']),
        room(physics, 'projectile-motion', 'Projectile Motion', 'Curved paths of thrown objects', 'new', now),
        room(physics, 'energy', 'Energy', 'Kinetic and potential energy', 'new', now),
      ], now),
      palace('computer-science', 'Computer Science', 'Computer Science', 'computer-science', 2, [
        room(cs, 'data-structures', 'Data Structures', 'Lists, stacks and queues', 'new', now),
        room(cs, 'computer-networks', 'Computer Networks', 'TCP vs UDP', 'new', now, ['tcp', 'udp', 'packets']),
      ], now),
    ],
  };
}
