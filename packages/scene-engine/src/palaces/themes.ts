import type { ThemeId } from '@memory-palace/shared';

/**
 * Per-subject palettes. Pastel walls, saturated roofs, one accent colour.
 * Keep every new theme inside this palette logic so the world stays cohesive
 * (docs/VISUAL_DIRECTION.md §Colour).
 */
export interface PalaceTheme {
  wall: string;
  roof: string;
  trim: string;
  accent: string;
  grass: string;
  window: string;
  /** Room interior wall colour. */
  roomWall: string;
  floor: string;
}

export const PALACE_THEMES: Record<ThemeId, PalaceTheme> = {
  mathematics: { wall: '#f4e9ff', roof: '#8a6fd1', trim: '#ffffff', accent: '#ffc857', grass: '#8fd694', window: '#fff3b0', roomWall: '#efe4ff', floor: '#e8c99b' },
  physics: { wall: '#e6f2ff', roof: '#4d8dff', trim: '#ffffff', accent: '#ff6b6b', grass: '#7fd18b', window: '#d6f0ff', roomWall: '#e3efff', floor: '#e2c290' },
  'computer-science': { wall: '#e2fbf8', roof: '#36577f', trim: '#f8ffff', accent: '#18d4c3', grass: '#94e1a0', window: '#b8fff6', roomWall: '#dff6f4', floor: '#d9c4a3' },
  biology: { wall: '#f2fbef', roof: '#9ee6c2', trim: '#ffffff', accent: '#ff8fa3', grass: '#6fcf7f', window: '#e8ffe0', roomWall: '#eaf8e6', floor: '#dcc59a' },
  history: { wall: '#f1e3c8', roof: '#9c6644', trim: '#fff7e6', accent: '#c8553d', grass: '#a3d98c', window: '#ffe8b3', roomWall: '#f3e6cf', floor: '#c9a47a' },
  chemistry: { wall: '#fff1e8', roof: '#20c997', trim: '#ffffff', accent: '#845ef7', grass: '#8fd694', window: '#e3fff4', roomWall: '#fff0e6', floor: '#e3c79c' },
  language: { wall: '#fff8e6', roof: '#ef476f', trim: '#ffffff', accent: '#118ab2', grass: '#8fd694', window: '#fff1c1', roomWall: '#fff4dd', floor: '#e6c89a' },
  generic: { wall: '#fdf8e4', roof: '#f07167', trim: '#ffffff', accent: '#00afb9', grass: '#8fd694', window: '#fff4c2', roomWall: '#fbf2dc', floor: '#e4c696' },
};

export function getTheme(theme: ThemeId): PalaceTheme {
  return PALACE_THEMES[theme] ?? PALACE_THEMES.generic;
}

/** Deterministic PRNG (mulberry32) so islands look the same on every load. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
