import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASSET_IDS, createEmptyScene } from '@memory-palace/shared';
import { ASSET_REGISTRY } from '../registry/asset-registry';
import { reduceScene } from './scene-reducer';
import { SceneController } from './scene-controller';
import { multiplicationScript, gravityScript, networkScript } from './mock-scenes';
import { computeGroupLayout } from '../primitives/layouts';

const group = (groupCount: number, itemsPerGroup: number, extra: Record<string, unknown> = {}) => ({
  version: 1,
  commandId: `g-${groupCount}-${itemsPerGroup}`,
  action: 'CREATE_GROUP',
  parameters: { groupId: 'apples', itemAssetId: 'apple', groupCount, itemsPerGroup, containerAssetId: 'basket', ...extra },
});

describe('asset registry', () => {
  it('covers every asset id in the shared contract', () => {
    for (const id of ASSET_IDS) expect(ASSET_REGISTRY[id]?.id).toBe(id);
  });
});

describe('scene reducer', () => {
  it('creates three baskets with four apples each (multiplication)', () => {
    const { scene, result } = reduceScene(createEmptyScene(), group(3, 4));
    expect(result.status).toBe('applied');
    expect(scene.objects.filter((o) => o.assetId === 'basket')).toHaveLength(3);
    expect(scene.objects.filter((o) => o.assetId === 'apple')).toHaveLength(12);
    expect(scene.objects.find((o) => o.id === 'apples-item-2-4')).toBeDefined();
    expect(scene.revision).toBe(1);
  });

  it('re-creating a group replaces it ("show me only two baskets")', () => {
    const first = reduceScene(createEmptyScene(), group(3, 4)).scene;
    const second = reduceScene(first, { ...group(2, 4), commandId: 'g2' }).scene;
    expect(second.objects.filter((o) => o.assetId === 'basket')).toHaveLength(2);
    expect(second.objects.filter((o) => o.assetId === 'apple')).toHaveLength(8);
  });

  it('rejects invalid commands without changing state', () => {
    const empty = createEmptyScene();
    const { scene, result } = reduceScene(empty, { version: 1, commandId: 'bad', action: 'CREATE_GROUP', parameters: { groupId: 'x' } });
    expect(result.status).toBe('rejected');
    expect(result.error?.code).toBe('INVALID');
    expect(scene).toBe(empty);
  });

  it('reports NOT_FOUND for missing targets and CONFLICT for duplicate ids', () => {
    const empty = createEmptyScene();
    expect(reduceScene(empty, { version: 1, commandId: 'h', action: 'HIGHLIGHT_OBJECT', parameters: { targetId: 'ghost' } }).result.error?.code).toBe('NOT_FOUND');
    const spawn = { version: 1, commandId: 's', action: 'SPAWN_OBJECT', parameters: { objectId: 'ball', assetId: 'ball', position: { x: 0, y: 1, z: 0 } } };
    const once = reduceScene(empty, spawn).scene;
    expect(reduceScene(once, spawn).result.error?.code).toBe('CONFLICT');
  });

  it('targets whole groups for highlight, animation and removal', () => {
    let scene = reduceScene(createEmptyScene(), group(2, 3)).scene;
    scene = reduceScene(scene, { version: 1, commandId: 'h', action: 'HIGHLIGHT_OBJECT', parameters: { targetId: 'apples' } }).scene;
    expect(scene.objects.every((o) => o.highlighted)).toBe(true);
    scene = reduceScene(scene, { version: 1, commandId: 'a', action: 'PLAY_ANIMATION', parameters: { targetId: 'apples', animation: 'bounce' } }).scene;
    expect(scene.objects.every((o) => o.animation === 'bounce' && o.animationNonce === 1)).toBe(true);
    scene = reduceScene(scene, { version: 1, commandId: 'r', action: 'REMOVE_OBJECT', parameters: { targetId: 'apples' } }).scene;
    expect(scene.objects).toHaveLength(0);
  });

  it('places container-only groups and item groups at the same centres', () => {
    const containersOnly = computeGroupLayout({ groupCount: 3, itemsPerGroup: 0, layout: 'row' });
    const withItems = computeGroupLayout({ groupCount: 3, itemsPerGroup: 4, layout: 'row' });
    expect(containersOnly.containers).toEqual(withItems.containers);
  });
});

describe('scene controller scheduling and cancellation', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('applies delayed commands later and reports them as scheduled', () => {
    const controller = new SceneController();
    const result = controller.execute({ ...group(3, 4), delayMs: 500 });
    expect(result.status).toBe('scheduled');
    expect(controller.getSnapshot().objects).toHaveLength(0);
    vi.advanceTimersByTime(500);
    expect(controller.getSnapshot().objects).toHaveLength(15);
  });

  it('cancelPending() drops queued commands on barge-in but keeps applied state', () => {
    const controller = new SceneController();
    for (const command of multiplicationScript(3, 4)) controller.execute(command);
    const appliedSoFar = controller.getSnapshot().objects.length;
    expect(appliedSoFar).toBe(3); // baskets only
    expect(controller.pendingCount).toBeGreaterThan(0);
    const cancelled = controller.cancelPending('user interrupted');
    expect(cancelled.length).toBeGreaterThan(0);
    vi.advanceTimersByTime(10_000);
    expect(controller.getSnapshot().objects).toHaveLength(appliedSoFar);
  });

  it("replace: 'pending' supersedes an outdated explanation", () => {
    const controller = new SceneController();
    for (const command of multiplicationScript(3, 4)) controller.execute(command);
    for (const command of multiplicationScript(2, 4)) controller.execute(command); // starts with replace: 'pending'
    vi.advanceTimersByTime(10_000);
    const scene = controller.getSnapshot();
    expect(scene.objects.filter((o) => o.assetId === 'basket')).toHaveLength(2);
    expect(scene.objects.filter((o) => o.assetId === 'apple')).toHaveLength(8);
    expect(scene.labels.find((l) => l.id === 'equation')?.text).toBe('2 × 4 = 8');
  });

  it('notifies subscribers and emits events', () => {
    const controller = new SceneController();
    const listener = vi.fn();
    const events: string[] = [];
    controller.subscribe(listener);
    controller.onEvent((event) => events.push(event.type));
    controller.execute(group(1, 1));
    controller.execute({ version: 1, commandId: 'bad', action: 'NOPE', parameters: {} });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['applied', 'rejected']);
  });

  it('every mock script is valid', () => {
    const controller = new SceneController();
    for (const script of [multiplicationScript(), gravityScript(true), gravityScript(false), networkScript()]) {
      for (const command of script) expect(controller.execute(command).status).not.toBe('rejected');
      vi.advanceTimersByTime(10_000);
    }
  });
});
