import type { NavigationCommandInput } from './navigation-schema';
import type { SceneCommandInput } from './scene-schema';

/**
 * OFFLINE MOCK FIXTURES, not topic-specific engine logic.
 * Example payloads — the same shapes the voice agent will produce.
 * Use them to develop each module without the others:
 *  - Samuel: feed EXAMPLE_MULTIPLICATION_SCRIPT into his SceneController / dev bench.
 *  - Zihao:  dispatch EXAMPLE_NAVIGATION_COMMANDS through the app store.
 *  - Andrés: assert his tool layer produces equivalent commands.
 * They are validated by packages/shared/src/contracts.test.ts.
 */

export const EXAMPLE_MULTIPLICATION_SCRIPT: SceneCommandInput[] = [
  { version: 1, commandId: 'example-reset', action: 'RESET_SCENE', sequenceId: 'mult-3x4', replace: 'pending', parameters: { keepEnvironment: true } },
  {
    version: 1,
    commandId: 'example-baskets',
    action: 'CREATE_GROUP',
    sequenceId: 'mult-3x4',
    // "Imagine three baskets…" — containers only.
    parameters: { groupId: 'baskets', itemAssetId: 'apple', containerAssetId: 'basket', groupCount: 3, itemsPerGroup: 0, layout: 'row', groupLabel: 'basket {n}' },
  },
  {
    version: 1,
    commandId: 'example-apples',
    action: 'CREATE_GROUP',
    sequenceId: 'mult-3x4',
    delayMs: 1500,
    // "…with four apples in each." — same groupCount + layout ⇒ lands in the baskets.
    parameters: { groupId: 'apples', itemAssetId: 'apple', groupCount: 3, itemsPerGroup: 4, layout: 'row' },
  },
  {
    version: 1,
    commandId: 'example-equation',
    action: 'SHOW_LABEL',
    sequenceId: 'mult-3x4',
    delayMs: 3000,
    parameters: { labelId: 'equation', text: '3 × 4 = 12', position: { x: 0, y: 2.2, z: 0 } },
  },
  { version: 1, commandId: 'example-bounce', action: 'PLAY_ANIMATION', sequenceId: 'mult-3x4', delayMs: 3600, parameters: { targetId: 'apples', animation: 'bounce' } },
];

/** "Wait, show me only two baskets" — supersedes the queued steps above. */
export const EXAMPLE_INTERRUPTION_REPLACEMENT: SceneCommandInput[] = [
  { version: 1, commandId: 'example-two-baskets', action: 'CREATE_GROUP', replace: 'pending', parameters: { groupId: 'baskets', itemAssetId: 'apple', containerAssetId: 'basket', groupCount: 2, itemsPerGroup: 0 } },
  { version: 1, commandId: 'example-two-apples', action: 'CREATE_GROUP', parameters: { groupId: 'apples', itemAssetId: 'apple', groupCount: 2, itemsPerGroup: 4 } },
];

export const EXAMPLE_NAVIGATION_COMMANDS: NavigationCommandInput[] = [
  { version: 1, commandId: 'nav-1', action: 'SELECT_PALACE', parameters: { target: 'Mathematics' } },
  { version: 1, commandId: 'nav-2', action: 'SELECT_ROOM', parameters: { target: 'multiplication' } },
  { version: 1, commandId: 'nav-3', action: 'CREATE_ROOM', parameters: { title: 'Multiplication Practice', captureCurrentScene: true, enterRoom: false } },
  { version: 1, commandId: 'nav-4', action: 'NAVIGATE_TO_WORLD', parameters: {} },
  { version: 1, commandId: 'nav-5', action: 'CREATE_PALACE', parameters: { name: 'Biology', subject: 'Biology' } },
  { version: 1, commandId: 'nav-6', action: 'FIND_KNOWLEDGE', parameters: { query: 'exponential growth' } },
];

/** Round 4: data-only construction, local part targeting, spatial placement and motion. */
export const EXAMPLE_DNA_SCRIPT: SceneCommandInput[] = [
  { version: 1, commandId: 'dna-reset', action: 'RESET_SCENE', replace: 'pending', parameters: {} },
  { version: 1, commandId: 'dna-build', action: 'BUILD_MODEL', parameters: { modelId: 'dna', generator: { kind: 'helix', turns: 2, height: 2.4, radius: 0.55, rungs: 20, double: true, rungColors: ['#63e6be', '#ffd166', '#f284a5', '#aa96ff'] }, placement: { slot: 'center' }, build: { mode: 'sequential' } } },
  { version: 1, commandId: 'dna-highlight', action: 'HIGHLIGHT_OBJECT', delayMs: 1800, parameters: { targetId: 'dna/rung-1-a' } },
];
