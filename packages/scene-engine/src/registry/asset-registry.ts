import type { AnimationId, AssetId } from '@memory-palace/shared';

/**
 * Asset registry. Every AssetId in the shared contract must be listed here
 * (a test enforces it). Today every asset is procedural (built from Three.js
 * primitives in primitives/AssetMesh.tsx), so `source` is "procedural".
 * When a GLB replaces one, set source: "glb" + path and record its license.
 */
export interface AssetDefinition {
  id: AssetId;
  name: string;
  category: 'counting' | 'container' | 'character' | 'nature' | 'shape' | 'diagram' | 'space' | 'structure';
  tags: string[];
  source: 'procedural' | 'glb';
  /** Served path when source === 'glb' (files live in apps/web/public/assets/). */
  path?: string;
  defaultScale: number;
  /** Approximate height at scale 1, used for stacking and "fall to the floor". */
  height: number;
  defaultColor: string;
  supportedAnimations: AnimationId[];
  license: { name: string; author: string; url?: string };
}

const ALL_MOTION: AnimationId[] = ['none', 'spawn', 'bounce', 'spin', 'pulse', 'fall', 'float', 'shake'];
const PROCEDURAL_LICENSE = { name: 'Project original (procedural)', author: 'Memory Palace team' } as const;

export const ASSET_REGISTRY: Record<AssetId, AssetDefinition> = {
  apple: { id: 'apple', name: 'Apple', category: 'counting', tags: ['fruit', 'count', 'math'], source: 'procedural', defaultScale: 1, height: 0.36, defaultColor: '#e8505b', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  ball: { id: 'ball', name: 'Ball', category: 'counting', tags: ['physics', 'gravity', 'count'], source: 'procedural', defaultScale: 1, height: 0.4, defaultColor: '#ff9f43', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  cube: { id: 'cube', name: 'Cube', category: 'shape', tags: ['shape', 'block', 'count', 'volume'], source: 'procedural', defaultScale: 1, height: 0.4, defaultColor: '#54a0ff', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  sphere: { id: 'sphere', name: 'Sphere', category: 'shape', tags: ['shape', 'atom', 'node'], source: 'procedural', defaultScale: 1, height: 0.4, defaultColor: '#a29bfe', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  basket: { id: 'basket', name: 'Basket', category: 'container', tags: ['group', 'container', 'math'], source: 'procedural', defaultScale: 1, height: 0.45, defaultColor: '#c98b4f', supportedAnimations: ['none', 'spawn', 'bounce', 'pulse', 'shake'], license: PROCEDURAL_LICENSE },
  character: { id: 'character', name: 'Friendly character', category: 'character', tags: ['person', 'messenger', 'guide'], source: 'procedural', defaultScale: 1, height: 1.1, defaultColor: '#48dbfb', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  robot: { id: 'robot', name: 'Robot', category: 'character', tags: ['computer', 'packet', 'agent'], source: 'procedural', defaultScale: 1, height: 1.0, defaultColor: '#c8d6e5', supportedAnimations: ALL_MOTION, license: PROCEDURAL_LICENSE },
  tree: { id: 'tree', name: 'Tree', category: 'nature', tags: ['biology', 'plant', 'growth'], source: 'procedural', defaultScale: 1, height: 1.4, defaultColor: '#1dd1a1', supportedAnimations: ['none', 'spawn', 'bounce', 'pulse', 'shake'], license: PROCEDURAL_LICENSE },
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
