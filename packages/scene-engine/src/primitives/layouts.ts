import type { GroupLayout, Vec3 } from '@memory-palace/shared';

/**
 * Pure layout math for procedural educational primitives. Everything here is
 * deterministic so the agent can rely on stable positions and tests can
 * assert them.
 */

export interface GroupLayoutResult {
  containers: Vec3[];
  /** items[g][i] = position of item i in group g */
  items: Vec3[][];
}

const CONTAINER_SPACING = 1.7;

function containerCenters(groupCount: number, layout: GroupLayout, center: Vec3): Vec3[] {
  if (layout === 'circle') {
    const radius = Math.max(1.4, (groupCount * CONTAINER_SPACING) / (2 * Math.PI));
    return Array.from({ length: groupCount }, (_, g) => {
      const angle = (g / groupCount) * Math.PI * 2 - Math.PI / 2;
      return { x: center.x + Math.cos(angle) * radius, y: center.y, z: center.z + Math.sin(angle) * radius };
    });
  }
  if (layout === 'grid') {
    const columns = Math.ceil(Math.sqrt(groupCount));
    const rows = Math.ceil(groupCount / columns);
    return Array.from({ length: groupCount }, (_, g) => {
      const column = g % columns;
      const row = Math.floor(g / columns);
      return {
        x: center.x + (column - (columns - 1) / 2) * CONTAINER_SPACING,
        y: center.y,
        z: center.z + (row - (rows - 1) / 2) * CONTAINER_SPACING,
      };
    });
  }
  return Array.from({ length: groupCount }, (_, g) => ({
    x: center.x + (g - (groupCount - 1) / 2) * CONTAINER_SPACING,
    y: center.y,
    z: center.z,
  }));
}

/** Items inside a container: a compact grid, slightly above the container rim. */
function itemOffsets(itemsPerGroup: number, itemHeight: number): Vec3[] {
  const columns = itemsPerGroup <= 4 ? 2 : 3;
  const perLayer = columns * columns;
  const spacing = 0.32;
  return Array.from({ length: itemsPerGroup }, (_, i) => {
    const layer = Math.floor(i / perLayer);
    const indexInLayer = i % perLayer;
    const inLayer = Math.min(perLayer, itemsPerGroup - layer * perLayer);
    const layerColumns = Math.min(columns, inLayer);
    const layerRows = Math.ceil(inLayer / columns);
    const column = indexInLayer % columns;
    const row = Math.floor(indexInLayer / columns);
    return {
      x: (column - (layerColumns - 1) / 2) * spacing,
      y: 0.32 + layer * itemHeight * 0.9,
      z: (row - (layerRows - 1) / 2) * spacing,
    };
  });
}

export function computeGroupLayout(options: {
  groupCount: number;
  itemsPerGroup: number;
  layout: GroupLayout;
  center?: Vec3;
  itemHeight?: number;
}): GroupLayoutResult {
  const center = options.center ?? { x: 0, y: 0, z: 0 };
  const containers = containerCenters(options.groupCount, options.layout, center);
  const offsets = itemOffsets(options.itemsPerGroup, options.itemHeight ?? 0.36);
  const items = containers.map((container) =>
    offsets.map((offset) => ({ x: container.x + offset.x, y: container.y + offset.y, z: container.z + offset.z })),
  );
  return { containers, items };
}

/** Islands on the world map: a gentle spiral so new palaces always find space. */
export function islandPosition(islandIndex: number): Vec3 {
  if (islandIndex === 0) return { x: -7, y: 0, z: 1 };
  if (islandIndex === 1) return { x: 7, y: 0.6, z: -1 };
  if (islandIndex === 2) return { x: 0, y: -0.4, z: -9 };
  const ring = islandIndex - 3;
  const angle = ring * 2.399963 + 0.6; // golden angle
  const radius = 14 + ring * 1.6;
  return { x: Math.cos(angle) * radius, y: (ring % 3) * 0.5 - 0.5, z: Math.sin(angle) * radius };
}
