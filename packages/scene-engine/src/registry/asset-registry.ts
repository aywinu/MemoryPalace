import type { AnimationId, AssetId } from '@memory-palace/shared';

/**
 * Asset registry. Every AssetId in the shared contract must be listed here
 * (a test enforces it). GLBs retain the original procedural fallback.
 * Model metadata also covers world dressing without expanding the agent vocabulary.
 */
export interface AssetDefinition {
  id: AssetId;
  name: string;
  category: 'counting' | 'container' | 'character' | 'nature' | 'shape' | 'diagram' | 'space' | 'structure';
  tags: string[];
  source: 'procedural' | 'glb';
  /** Served path when source === 'glb' (files live in apps/web/public/assets/). */
  path?: string;
  /** Runtime model key; the path/license stay explicit for capability tooling. */
  model?: ModelId;
  defaultScale: number;
  /** Approximate height at scale 1, used for stacking and "fall to the floor". */
  height: number;
  defaultColor: string;
  supportedAnimations: AnimationId[];
  license: { name: string; author: string; url?: string };
}

const ALL_MOTION: AnimationId[] = ['none', 'spawn', 'bounce', 'spin', 'pulse', 'fall', 'float', 'shake'];
const PROCEDURAL_LICENSE = { name: 'Project original (procedural)', author: 'Memory Palace team' } as const;

const ROBOT_LICENSE = { name: 'CC0-1.0', author: 'Tomás Laulhé (Quaternius); morph targets by Don McCurdy', url: 'https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive' };
const PLATFORMER_LICENSE = { name: 'CC0-1.0', author: 'Kenney', url: 'https://github.com/KenneyNL/Starter-Kit-3D-Platformer' };
const CITY_LICENSE = { name: 'CC0-1.0', author: 'Kenney', url: 'https://github.com/KenneyNL/Starter-Kit-City-Builder' };

export interface ModelDefinition {
  source: 'glb';
  path: string;
  license: AssetDefinition['license'];
  idle?: string;
  walk?: string;
}
const city = (file: string): ModelDefinition => ({ source: 'glb', path: `/assets/models/kenney-city/${file}.glb`, license: CITY_LICENSE });
const platformer = (file: string): ModelDefinition => ({ source: 'glb', path: `/assets/models/kenney-platformer/${file}.glb`, license: PLATFORMER_LICENSE });

/** All bundled files, including optional dressing. Nothing loads from a CDN. */
export const MODEL_REGISTRY = {
  guide: { source: 'glb', path: '/assets/models/characters/robot-expressive.glb', license: ROBOT_LICENSE, idle: 'Idle', walk: 'Walking' },
  student: { ...platformer('character'), idle: 'idle', walk: 'walk' },
  tallTrees: city('grass-trees-tall'),
} satisfies Record<string, ModelDefinition>;
export type ModelId = keyof typeof MODEL_REGISTRY;
export const MODEL_TEXTURES = [
  { path: '/assets/models/kenney-city/Textures/colormap.png', license: CITY_LICENSE },
  { path: '/assets/models/kenney-platformer/Textures/colormap.png', license: PLATFORMER_LICENSE },
];

export const ASSET_REGISTRY: Record<AssetId, AssetDefinition> = {
  apple: { id: 'apple', name: 'Apple', category: 'counting', tags: ['fruit', 'count', 'math'], source: 'procedural', defaultScale: 1, height: 0.36, defaultColor: '#e8505b', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  ball: { id: 'ball', name: 'Ball', category: 'counting', tags: ['physics', 'gravity', 'count'], source: 'procedural', defaultScale: 1, height: 0.4, defaultColor: '#ff9f43', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  cube: { id: 'cube', name: 'Cube', category: 'shape', tags: ['shape', 'block', 'count', 'volume'], source: 'procedural', defaultScale: 1, height: 0.4, defaultColor: '#54a0ff', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  sphere: { id: 'sphere', name: 'Sphere', category: 'shape', tags: ['shape', 'atom', 'node'], source: 'procedural', defaultScale: 1, height: 0.4, defaultColor: '#a29bfe', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  basket: { id: 'basket', name: 'Basket', category: 'container', tags: ['group', 'container', 'math'], source: 'procedural', defaultScale: 1, height: 0.45, defaultColor: '#c98b4f', supportedAnimations: ['none', 'spawn', 'bounce', 'pulse', 'shake'], license: PROCEDURAL_LICENSE },
  character: { id: 'character', name: 'Friendly character', category: 'character', tags: ['person', 'messenger', 'guide'], source: 'glb', model: 'student', path: MODEL_REGISTRY.student.path, defaultScale: 1, height: 1.1, defaultColor: '#48dbfb', supportedAnimations: ALL_MOTION, license: MODEL_REGISTRY.student.license },
  robot: { id: 'robot', name: 'Robot', category: 'character', tags: ['computer', 'packet', 'agent'], source: 'glb', model: 'guide', path: MODEL_REGISTRY.guide.path, defaultScale: 1, height: 1.0, defaultColor: '#c8d6e5', supportedAnimations: ALL_MOTION, license: MODEL_REGISTRY.guide.license },
  tree: { id: 'tree', name: 'Tree', category: 'nature', tags: ['biology', 'plant', 'growth'], source: 'glb', model: 'tallTrees', path: MODEL_REGISTRY.tallTrees.path, defaultScale: 1, height: 1.4, defaultColor: '#1dd1a1', supportedAnimations: ['none', 'spawn', 'bounce', 'pulse', 'shake'], license: MODEL_REGISTRY.tallTrees.license },
  arrow: { id: 'arrow', name: 'Arrow', category: 'diagram', tags: ['direction', 'force', 'vector'], source: 'procedural', defaultScale: 1, height: 0.2, defaultColor: '#feca57', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  star: { id: 'star', name: 'Star', category: 'shape', tags: ['reward', 'highlight'], source: 'procedural', defaultScale: 1, height: 0.5, defaultColor: '#feca57', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  box: { id: 'box', name: 'Parcel box', category: 'container', tags: ['packet', 'delivery', 'network'], source: 'procedural', defaultScale: 1, height: 0.4, defaultColor: '#d4a373', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  planet: { id: 'planet', name: 'Planet', category: 'space', tags: ['gravity', 'orbit', 'astronomy'], source: 'procedural', defaultScale: 1, height: 1.0, defaultColor: '#5f27cd', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  platform: { id: 'platform', name: 'Platform', category: 'structure', tags: ['stage', 'base'], source: 'procedural', defaultScale: 1, height: 0.15, defaultColor: '#dfe6e9', supportedAnimations: ['none', 'spawn', 'pulse'], license: PROCEDURAL_LICENSE },
  'graph-axes': { id: 'graph-axes', name: 'Graph axes', category: 'diagram', tags: ['graph', 'function', 'chart'], source: 'procedural', defaultScale: 1, height: 2.0, defaultColor: '#2d3436', supportedAnimations: ['none', 'spawn'], license: PROCEDURAL_LICENSE },
};

export function getAsset(id: AssetId): AssetDefinition {
  return ASSET_REGISTRY[id];
}

/**
 * One line per asset: the concise capability list sent to the voice agent.
 * Keep it short — it is part of every session's prompt.
 */
export function describeAssetCapabilities(): string {
  return Object.values(ASSET_REGISTRY)
    .map((asset) => `${asset.id} (${asset.tags.slice(0, 3).join('/')})`)
    .join(', ');
}
