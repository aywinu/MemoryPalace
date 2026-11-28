/**
 * Framework-free part of the scene engine (no React, no Three.js).
 * Safe to import from Node (tests, server) and from the voice-agent mock.
 */
export * from './registry/asset-registry';
export * from './primitives/layouts';
export * from './commands/scene-reducer';
export * from './commands/scene-controller';
export * from './commands/mock-scenes';

export * from './primitives/generators';
export * from './primitives/plot';
export * from './primitives/placement';
export * from './library/model-library';
export * from './behaviors/kinematics';
export * from './behaviors/keyframes';
