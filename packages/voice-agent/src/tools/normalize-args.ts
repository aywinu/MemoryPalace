/**
 * Forgiving pre-validation for model tool arguments ("be liberal in what you accept").
 * Real GPT-Live runs sent natural formats that strict Zod schemas rejected
 * (BUILD_MODEL errors): ids like "Pizza Base", colours like "red" or "#f00",
 * vectors as [x, y, z], sizes as a single number, shapes like "cube"/"ball".
 * This pass rewrites them into the canonical contract BEFORE Zod validates, so
 * the published JSON schemas stay strict and descriptive for the model.
 */

const NAMED_COLORS: Record<string, string> = {
  red: '#e63946', orange: '#f4a261', yellow: '#ffd166', gold: '#e9b949', green: '#2a9d8f', lime: '#8ac926',
  blue: '#3a86ff', navy: '#1d3557', cyan: '#4cc9f0', teal: '#2a9d8f', purple: '#8e44ad', violet: '#9b5de5',
  magenta: '#f15bb5', pink: '#ff8fab', brown: '#8d5524', beige: '#e9d8a6', tan: '#d2b48c', black: '#222222',
  white: '#f8f9fa', gray: '#9aa0a6', grey: '#9aa0a6', silver: '#c0c0c0', crimson: '#c1121f', maroon: '#800000',
  olive: '#808000', cream: '#fff1d6', skyblue: '#87ceeb', lightblue: '#a8dadc', darkgreen: '#2d6a4f',
  darkblue: '#1d3557', lightgreen: '#95d5b2', salmon: '#fa8072', coral: '#ff7f50', turquoise: '#40e0d0',
};

const SHAPE_SYNONYMS: Record<string, string> = {
  cube: 'box', block: 'box', cuboid: 'box', rectangle: 'box', brick: 'box', square: 'box',
  ball: 'sphere', orb: 'sphere', circle: 'cylinder', disc: 'cylinder', disk: 'cylinder', coin: 'cylinder',
  pyramid: 'cone', triangle: 'cone', spike: 'cone', donut: 'torus', doughnut: 'torus', pill: 'capsule',
  rod: 'cylinder', pipe: 'tube', line: 'tube', curve: 'tube', label: 'text', flat: 'plane',
};

const MATERIAL_SYNONYMS: Record<string, string> = {
  plastic: 'glossy', shiny: 'glossy', metallic: 'metal', steel: 'metal', gold: 'metal', iron: 'metal',
  transparent: 'glass', crystal: 'glass', emissive: 'glow', light: 'glow', neon: 'glow', cartoon: 'toon',
  matt: 'matte', rough: 'matte', wood: 'matte', stone: 'matte', fabric: 'matte',
};

const ID_KEYS = new Set([
  'objectId', 'modelId', 'groupId', 'plotId', 'labelId', 'linkId', 'arrowId', 'diagramId', 'packetId',
  'id', 'relativeTo', 'a', 'b', 'from', 'to',
]);
const ID_LIST_KEYS = new Set(['partIds', 'path']);
const TARGET_KEYS = new Set(['targetId']);
const VEC_KEYS = new Set(['position', 'to', 'offset', 'center', 'rotationDeg', 'rotationStepDeg', 'impulse', 'torque', 'gravity', 'anchorA', 'anchorB', 'axis']);
const SIZE_KEYS = new Set(['size']);

export function toKebabId(value: string): string {
  const kebab = value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return kebab || 'item';
}

function normalizeTarget(value: string): string {
  return value.includes('/') ? value.split('/').slice(0, 2).map(toKebabId).join('/') : toKebabId(value);
}

export function normalizeColor(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const v = value.trim().toLowerCase().replace(/\s+/g, '');
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  if (/^[0-9a-f]{6}$/.test(v)) return `#${v}`;
  if (/^#[0-9a-f]{8}$/.test(v)) return v.slice(0, 7);
  return NAMED_COLORS[v] ?? NAMED_COLORS[v.replace(/^(light|dark)/, '')] ?? '#b0b0b0';
}

function toVec(value: unknown): unknown {
  if (Array.isArray(value) && value.length >= 2 && value.every((n) => typeof n === 'number')) {
    return { x: value[0], y: value[1], z: value[2] ?? 0 };
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const v = value as Record<string, unknown>;
    if ('x' in v || 'y' in v || 'z' in v) {
      return { x: Number(v.x ?? 0) || 0, y: Number(v.y ?? 0) || 0, z: Number(v.z ?? 0) || 0 };
    }
  }
  return value;
}

function toSize(value: unknown): unknown {
  // Scalar sizes are valid in some schemas (graph node size); parts expand them in fixParts().
  if (typeof value === 'number') return value;
  // Only vector-like sizes are rewritten ({width,height} plot sizes stay as they are).
  const vectorLike = Array.isArray(value) || (value && typeof value === 'object' && ('x' in value || 'y' in value || 'z' in value));
  if (!vectorLike) return value;
  const vec = toVec(value);
  if (vec && typeof vec === 'object' && !Array.isArray(vec)) {
    const v = vec as { x: number; y: number; z: number };
    const clampSize = (n: number) => Math.min(40, Math.max(0.01, Math.abs(Number(n) || 0.01)));
    return { x: clampSize(v.x), y: clampSize(v.y ?? v.x), z: clampSize(v.z ?? v.x) };
  }
  return value;
}

function normalizeNode(key: string | undefined, value: unknown, parentKey?: string): unknown {
  if (value === null || value === undefined) return value;
  if (key && ID_KEYS.has(key) && typeof value === 'string') return toKebabId(value);
  if (key && TARGET_KEYS.has(key) && typeof value === 'string') return normalizeTarget(value);
  if (key && ID_LIST_KEYS.has(key) && Array.isArray(value)) return value.map((v) => (typeof v === 'string' ? normalizeTarget(v) : v));
  if (key && /colou?r$/i.test(key)) return normalizeColor(value);
  if (key && /colou?rs$|colorCycle$/i.test(key) && Array.isArray(value)) return value.map(normalizeColor);
  if (key === 'shape' && typeof value === 'string') {
    const s = value.trim().toLowerCase();
    return SHAPE_SYNONYMS[s] ?? s;
  }
  if (key === 'material' && typeof value === 'string') {
    const m = value.trim().toLowerCase();
    return MATERIAL_SYNONYMS[m] ?? m;
  }
  if (key && SIZE_KEYS.has(key) && parentKey !== 'plot') return toSize(value);
  if (key && VEC_KEYS.has(key)) return toVec(value);
  if (key === 'points' && Array.isArray(value)) return value.map(toVec);
  // Graph/molecule edges reference node ids: normalize them the same way as the ids.
  if ((key === 'bonds' || key === 'edges') && Array.isArray(value)) {
    return value.map((pair) => (Array.isArray(pair) ? pair.map((v) => (typeof v === 'string' ? toKebabId(v) : v)) : normalizeNode(undefined, pair, key)));
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeNode(undefined, item, key));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = normalizeNode(k, v, key);
    return out;
  }
  return value;
}

/** Parts arrays: fill missing required fields with sane defaults and cap counts. */
function fixParts(parts: unknown, max: number): unknown {
  if (!Array.isArray(parts)) return parts;
  return parts.slice(0, max).map((part, i) => {
    if (!part || typeof part !== 'object') return part;
    const p = part as Record<string, unknown>;
    const shape = typeof p.shape === 'string' ? p.shape : 'box';
    return {
      ...p,
      shape,
      id: typeof p.id === 'string' ? p.id : `part-${i + 1}`,
      size: typeof p.size === 'number' ? { x: p.size, y: p.size, z: p.size } : (p.size ?? { x: 0.3, y: 0.3, z: 0.3 }),
      position: p.position ?? { x: 0, y: 0, z: 0 },
      ...(shape === 'text' && typeof p.text !== 'string' ? { text: String(p.label ?? p.name ?? 'text').slice(0, 24) } : {}),
      ...(typeof p.text === 'string' ? { text: p.text.slice(0, 24) } : {}),
    };
  });
}

export function normalizeToolArgs(toolName: string, args: unknown): unknown {
  const normalized = normalizeNode(undefined, args) as Record<string, unknown> | unknown;
  if (!normalized || typeof normalized !== 'object' || Array.isArray(normalized)) return normalized;
  const record = normalized as Record<string, unknown>;
  if ((toolName === 'build_model' || toolName === 'add_parts') && 'parts' in record) {
    record.parts = fixParts(record.parts, 80);
  }
  // Diagram spacing below the schema minimum is a common, harmless miss: clamp instead of rejecting.
  for (const key of ['spacing', 'levelGap'] as const) {
    if (typeof record[key] === 'number') record[key] = Math.min(6, Math.max(1.2, record[key] as number));
  }
  if (typeof record.label === 'string') record.label = record.label.slice(0, 80);
  if (typeof record.text === 'string' && toolName !== 'build_model') record.text = (record.text as string).slice(0, 120);
  return record;
}
