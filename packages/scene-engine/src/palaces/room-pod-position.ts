import { ISLAND_TOP_Y } from '../world/palace-position';
export function roomPodPosition(index: number, count: number): [number, number, number] {
  const spread = Math.min(Math.PI * 0.9, 0.42 * Math.max(1, count - 1));
  const angle = Math.PI / 2 + (count === 1 ? 0 : -spread / 2 + (spread * index) / (count - 1));
  const radius = 3.25;
  return [Math.cos(angle) * radius, ISLAND_TOP_Y + 0.1, Math.sin(angle) * radius];
}

