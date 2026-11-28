import type { SceneCommandInput } from '@memory-palace/shared';

/**
 * Ready-made command scripts so the renderer can be developed and demoed
 * without any AI. The mock agent reuses them, and Samuel's dev bench can
 * fire them directly. They are plain data — the same shape GPT-Live tools produce.
 */

let seq = 0;
const id = (name: string) => `mock-${name}-${(seq += 1)}`;

export function multiplicationScript(groups = 3, perGroup = 4, item: 'apple' | 'ball' | 'star' | 'cube' = 'apple'): SceneCommandInput[] {
  const sequenceId = `multiplication-${groups}x${perGroup}`;
  return [
    { version: 1, commandId: id('reset'), action: 'RESET_SCENE', parameters: { keepEnvironment: true }, sequenceId, replace: 'pending' },
    {
      version: 1,
      commandId: id('baskets'),
      action: 'CREATE_GROUP',
      sequenceId,
      // Containers only: "Imagine three baskets…"
      parameters: { groupId: 'baskets', itemAssetId: item, containerAssetId: 'basket', groupCount: groups, itemsPerGroup: 0, layout: 'row', groupLabel: 'basket {n}' },
    },
    {
      version: 1,
      commandId: id('items'),
      action: 'CREATE_GROUP',
      sequenceId,
      delayMs: 1600,
      // Same groupCount + layout ⇒ same container positions, so items land inside the baskets.
      parameters: { groupId: 'fruit', itemAssetId: item, groupCount: groups, itemsPerGroup: perGroup, layout: 'row' },
    },
    {
      version: 1,
      commandId: id('equation'),
      action: 'SHOW_LABEL',
      sequenceId,
      delayMs: 3600,
      parameters: { labelId: 'equation', text: `${groups} × ${perGroup} = ${groups * perGroup}`, position: { x: 0, y: 2.2, z: 0 } },
    },
    { version: 1, commandId: id('bounce'), action: 'PLAY_ANIMATION', sequenceId, delayMs: 4200, parameters: { targetId: 'fruit', animation: 'bounce' } },
  ];
}

export function gravityScript(gravity: boolean): SceneCommandInput[] {
  const sequenceId = `gravity-${gravity ? 'on' : 'off'}`;
  return [
    { version: 1, commandId: id('reset'), action: 'RESET_SCENE', parameters: { keepEnvironment: false }, sequenceId, replace: 'pending' },
    { version: 1, commandId: id('env'), action: 'SET_ENVIRONMENT', parameters: { gravity }, sequenceId },
    { version: 1, commandId: id('character'), action: 'SPAWN_OBJECT', sequenceId, parameters: { objectId: 'scientist', assetId: 'character', position: { x: -1.2, y: 0, z: 0 }, label: 'scientist' } },
    { version: 1, commandId: id('ball'), action: 'SPAWN_OBJECT', sequenceId, delayMs: 600, parameters: { objectId: 'ball', assetId: 'ball', position: { x: -0.5, y: 2.4, z: 0 }, animation: 'none' } },
    { version: 1, commandId: id('drop'), action: 'PLAY_ANIMATION', sequenceId, delayMs: 1500, parameters: { targetId: 'ball', animation: gravity ? 'fall' : 'float', loop: !gravity } },
    {
      version: 1,
      commandId: id('label'),
      action: 'SHOW_LABEL',
      sequenceId,
      delayMs: 1700,
      parameters: { labelId: 'gravity-note', text: gravity ? 'Gravity pulls the ball down' : 'No gravity: the ball keeps floating', position: { x: 0.5, y: 3, z: 0 } },
    },
  ];
}

export function networkScript(): SceneCommandInput[] {
  const sequenceId = 'tcp-udp';
  return [
    { version: 1, commandId: id('reset'), action: 'RESET_SCENE', parameters: {}, sequenceId, replace: 'pending' },
    { version: 1, commandId: id('tcp'), action: 'SPAWN_OBJECT', sequenceId, parameters: { objectId: 'tcp-courier', assetId: 'robot', position: { x: -2, y: 0, z: -0.8 }, label: 'TCP courier', color: '#54a0ff' } },
    { version: 1, commandId: id('udp'), action: 'SPAWN_OBJECT', sequenceId, parameters: { objectId: 'udp-courier', assetId: 'character', position: { x: -2, y: 0, z: 0.9 }, label: 'UDP courier', color: '#ff9f43' } },
    { version: 1, commandId: id('packets'), action: 'CREATE_GROUP', sequenceId, delayMs: 700, parameters: { groupId: 'packets', itemAssetId: 'box', groupCount: 1, itemsPerGroup: 4, layout: 'row', center: { x: -2, y: 0, z: 2.4 } } },
    { version: 1, commandId: id('move-tcp'), action: 'MOVE_OBJECT', sequenceId, delayMs: 1600, parameters: { targetId: 'tcp-courier', to: { x: 2, y: 0, z: -0.8 }, durationMs: 2400 } },
    { version: 1, commandId: id('move-udp'), action: 'MOVE_OBJECT', sequenceId, delayMs: 1600, parameters: { targetId: 'udp-courier', to: { x: 2.4, y: 0, z: 0.9 }, durationMs: 1000 } },
  ];
}
