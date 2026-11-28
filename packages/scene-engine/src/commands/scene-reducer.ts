import { reduceRelational } from './relational-reducer';
import { reduceCreative } from './creative-reducer';
import { withBounds, resolvePlacement, facingYaw } from '../primitives/placement';
import {
  SceneCommandSchema,
  formatZodError,
  type SceneCommand,
  type SceneCommandResult,
  type SceneObject,
  type SceneSnapshot,
  createEmptyScene,
} from '@memory-palace/shared';
import { getAsset } from '../registry/asset-registry';
import { computeGroupLayout } from '../primitives/layouts';

/**
 * Pure scene reducer: (snapshot, command) → (snapshot, result).
 * No timers, no React, no Three.js. The SceneController adds scheduling and
 * cancellation on top; the React renderer only reads snapshots.
 */

export interface ReduceOutcome {
  scene: SceneSnapshot;
  result: SceneCommandResult;
}

function rejected(scene: SceneSnapshot, command: { commandId?: string; action?: string }, code: 'INVALID' | 'NOT_FOUND' | 'CONFLICT', message: string): ReduceOutcome {
  return {
    scene,
    result: {
      commandId: command.commandId ?? 'unknown',
      action: (command.action as SceneCommandResult['action']) ?? 'UNKNOWN',
      status: 'rejected',
      affectedIds: [],
      revision: scene.revision,
      error: { code, message },
    },
  };
}

function applied(previous: SceneSnapshot, next: Omit<SceneSnapshot, 'revision'>, command: SceneCommand, affectedIds: string[]): ReduceOutcome {
  if (next.objects.length > 300 || next.labels.length > 40) return rejected(previous, command, 'INVALID', 'scene exceeds 300 objects or 40 labels');
  const scene = { ...next, objects: next.objects.map(withBounds), revision: previous.revision + 1 };
  return { scene, result: { commandId: command.commandId, action: command.action, status: 'applied', affectedIds, revision: scene.revision } };
}

/** Ids matching a target: the object itself, or every member of a group. */
export function resolveTargets(scene: SceneSnapshot, targetId: string): string[] {
  const direct = scene.objects.filter((object) => object.id === targetId).map((object) => object.id);
  if (direct.length) return direct;
  return scene.objects.filter((object) => object.groupId === targetId).map((object) => object.id);
}

function updateTargets(scene: SceneSnapshot, ids: string[], update: (object: SceneObject) => SceneObject): SceneObject[] {
  const set = new Set(ids);
  return scene.objects.map((object) => (set.has(object.id) ? update(object) : object));
}

function reduceSceneUnchecked(scene: SceneSnapshot, input: unknown): ReduceOutcome {
  const parsed = SceneCommandSchema.safeParse(input);
  if (!parsed.success) {
    const raw = (input ?? {}) as { commandId?: string; action?: string };
    return rejected(scene, raw, 'INVALID', formatZodError(parsed.error));
  }
  const command = parsed.data;
  const relational = reduceRelational(scene, command);
  if (relational) return relational;
  const creative = reduceCreative(scene, command);
  if (creative) return creative;

  switch (command.action) {
    case 'RESET_SCENE': {
      const empty = createEmptyScene();
      return applied(scene, { ...empty, environment: command.parameters.keepEnvironment ? scene.environment : empty.environment }, command, []);
    }

    case 'SPAWN_OBJECT': {
      const p = command.parameters;
      if (!p.position) return rejected(scene, command, 'INVALID', 'SPAWN_OBJECT requires a resolved position');
      if (scene.objects.some((object) => object.id === p.objectId)) {
        return rejected(scene, command, 'CONFLICT', `object "${p.objectId}" already exists; use MOVE_OBJECT or TRANSFORM_OBJECT`);
      }
      const asset = getAsset(p.assetId);
      const object: SceneObject = {
        id: p.objectId,
        assetId: p.assetId,
        position: p.position ?? { x: 0, y: 0, z: 0 },
        rotationY: (p.rotationDeg?.y ?? (p.facing ? facingYaw(p.facing) : (p.rotationY ?? 0) * 180 / Math.PI)) * Math.PI / 180,
        ...(p.rotationDeg ? { rotationDeg: p.rotationDeg } : {}),
        ...(p.physics ? { physics: p.physics } : {}),
        scale: p.scale ?? asset.defaultScale,
        animation: p.animation ?? 'spawn',
        animationLoop: false,
        highlighted: false,
        animationNonce: 0,
        ...(p.color ? { color: p.color } : {}),
        ...(p.label ? { label: p.label } : {}),
      };
      const placed = resolvePlacement(object, scene.objects, p);
      object.position = placed.position;
      object.scale = placed.scale;
      const out = applied(scene, { ...scene, objects: [...scene.objects, object] }, command, [object.id]);
      out.result.resolvedPosition = placed.position;
      if (placed.warnings.length) out.result.warnings = placed.warnings;
      return out;
    }

    case 'REMOVE_OBJECT': {
      const ids = resolveTargets(scene, command.parameters.targetId);
      if (!ids.length) return rejected(scene, command, 'NOT_FOUND', `no object or group "${command.parameters.targetId}"`);
      const set = new Set(ids);
      return applied(
        scene,
        { ...scene, objects: scene.objects.filter((object) => !set.has(object.id)), labels: scene.labels.filter((label) => !label.targetId || !set.has(label.targetId.split('/')[0]!)), constraints: scene.constraints?.filter(c => !set.has(c.a) && !set.has(c.b)) },
        command,
        ids,
      );
    }

    case 'MOVE_OBJECT': {
      const ids = resolveTargets(scene, command.parameters.targetId);
      if (!ids.length) return rejected(scene, command, 'NOT_FOUND', `no object or group "${command.parameters.targetId}"`);
      const p = command.parameters;
      if (!p.to && !p.position && !p.placement) return rejected(scene, command, 'INVALID', 'MOVE_OBJECT needs to, position or placement');
      // Moving a group translates every member by the same delta (relative to its first member).
      const anchor = scene.objects.find((object) => object.id === ids[0])!;
      const placed = resolvePlacement(anchor, scene.objects.filter(o => !ids.includes(o.id)), { ...p, position: p.position ?? p.to });
      const to = placed.position;
      const delta = { x: to.x - anchor.position.x, y: to.y - anchor.position.y, z: to.z - anchor.position.z };
      const objects = updateTargets(scene, ids, (object) => ({
        ...object,
        ...(object.id === anchor.id ? { scale: placed.scale } : {}),
        position: { x: object.position.x + delta.x, y: object.position.y + delta.y, z: object.position.z + delta.z },
      }));
      const out = applied(scene, { ...scene, objects }, command, ids);
      out.result.resolvedPosition = to;
      if (placed.warnings.length) out.result.warnings = placed.warnings;
      return out;
    }

    case 'TRANSFORM_OBJECT': {
      const p = command.parameters;
      const ids = resolveTargets(scene, p.targetId);
      if (!ids.length) return rejected(scene, command, 'NOT_FOUND', `no object or group "${p.targetId}"`);
      const objects = updateTargets(scene, ids, (object) => ({
        ...object,
        ...(p.scale !== undefined ? { scale: p.scale } : {}),
        ...(p.rotationY !== undefined ? { rotationY: p.rotationY, rotationDeg: { x: 0, y: p.rotationY * 180 / Math.PI, z: 0 } } : {}),
        ...(p.rotationDeg ? { rotationDeg: p.rotationDeg, rotationY: p.rotationDeg.y * Math.PI / 180 } : p.facing ? { rotationDeg: { x: 0, y: facingYaw(p.facing), z: 0 }, rotationY: facingYaw(p.facing) * Math.PI / 180 } : {}),
        ...(p.color ? { color: p.color } : {}),
        ...(p.label !== undefined ? { label: p.label } : {}),
      }));
      return applied(scene, { ...scene, objects }, command, ids);
    }

    case 'CREATE_GROUP': {
      const p = command.parameters;
      // Re-creating a group replaces it: "show me only two baskets" is one command.
      const remaining = scene.objects.filter((object) => object.groupId !== p.groupId);
      const itemAsset = getAsset(p.itemAssetId);
      const layout = computeGroupLayout({
        groupCount: p.groupCount,
        itemsPerGroup: p.itemsPerGroup,
        layout: p.layout,
        itemHeight: itemAsset.height,
        ...(p.center ? { center: p.center } : {}),
      });
      const created: SceneObject[] = [];
      layout.containers.forEach((position, g) => {
        if (p.containerAssetId) {
          created.push({
            id: `${p.groupId}-container-${g + 1}`,
            assetId: p.containerAssetId,
            position,
            rotationY: 0,
            scale: 1,
            groupId: p.groupId,
            orderInGroup: g * (p.itemsPerGroup + 1),
            animation: p.animation,
            animationLoop: false,
            highlighted: false,
            animationNonce: 0,
            ...(p.groupLabel ? { label: p.groupLabel.replace('{n}', String(g + 1)) } : {}),
          });
        }
        layout.items[g]!.forEach((itemPosition, i) => {
          created.push({
            id: `${p.groupId}-item-${g + 1}-${i + 1}`,
            assetId: p.itemAssetId,
            position: itemPosition,
            rotationY: (i * 0.7) % (Math.PI * 2),
            scale: itemAsset.defaultScale,
            groupId: p.groupId,
            orderInGroup: g * (p.itemsPerGroup + 1) + i + 1,
            animation: p.animation,
            animationLoop: false,
            highlighted: false,
            animationNonce: 0,
            ...(p.itemColor ? { color: p.itemColor } : {}),
          });
        });
      });
      return applied(scene, { ...scene, objects: [...remaining, ...created] }, command, [p.groupId, ...created.map((object) => object.id)]);
    }

    case 'PLAY_ANIMATION': {
      const p = command.parameters;
      const ids = resolveTargets(scene, p.targetId);
      if (!ids.length) return rejected(scene, command, 'NOT_FOUND', `no object or group "${p.targetId}"`);
      const objects = updateTargets(scene, ids, (object) => ({
        ...object,
        animation: p.animation,
        animationLoop: p.loop,
        animationNonce: object.animationNonce + 1,
      }));
      return applied(scene, { ...scene, objects }, command, ids);
    }

    case 'HIGHLIGHT_OBJECT': {
      const p = command.parameters;
      const ids = resolveTargets(scene, p.targetId);
      if (!ids.length) return rejected(scene, command, 'NOT_FOUND', `no object or group "${p.targetId}"`);
      const objects = updateTargets(scene, ids, (object) => {
        const next: SceneObject = { ...object, highlighted: p.enabled };
        if (p.color) next.highlightColor = p.color;
        return next;
      });
      return applied(scene, { ...scene, objects }, command, ids);
    }

    case 'SHOW_LABEL': {
      const p = command.parameters;
      if (p.targetId && !resolveTargets(scene, p.targetId).length) {
        return rejected(scene, command, 'NOT_FOUND', `cannot attach label to missing "${p.targetId}"`);
      }
      const label = {
        id: p.labelId,
        text: p.text,
        ...(p.targetId ? { targetId: p.targetId } : {}),
        ...(p.position ? { position: p.position } : {}),
      };
      const labels = [...scene.labels.filter((existing) => existing.id !== p.labelId), label];
      return applied(scene, { ...scene, labels }, command, [p.labelId]);
    }

    case 'HIDE_LABEL': {
      if (!scene.labels.some((label) => label.id === command.parameters.labelId)) {
        return rejected(scene, command, 'NOT_FOUND', `no label "${command.parameters.labelId}"`);
      }
      return applied(scene, { ...scene, labels: scene.labels.filter((label) => label.id !== command.parameters.labelId) }, command, [command.parameters.labelId]);
    }

    case 'SET_CAMERA_TARGET': {
      const p = command.parameters;
      let target = p.position;
      if (p.targetId) {
        const ids = resolveTargets(scene, p.targetId);
        const objects = scene.objects.filter((object) => ids.includes(object.id));
        if (!objects.length) return rejected(scene, command, 'NOT_FOUND', `no object or group "${p.targetId}"`);
        target = {
          x: objects.reduce((sum, object) => sum + object.position.x, 0) / objects.length,
          y: objects.reduce((sum, object) => sum + (object.bounds ? (object.bounds.min.y + object.bounds.max.y) / 2 : object.position.y), 0) / objects.length,
          z: objects.reduce((sum, object) => sum + object.position.z, 0) / objects.length,
        };
      }
      if (!target) return rejected(scene, command, 'INVALID', 'SET_CAMERA_TARGET needs targetId or position');
      return applied(scene, { ...scene, cameraTarget: target }, command, p.targetId ? [p.targetId] : []);
    }

    case 'SET_ENVIRONMENT': {
      return applied(scene, { ...scene, environment: { ...scene.environment, gravity: command.parameters.gravity, ...(scene.environment.physics ? { physics: { ...scene.environment.physics, gravity: command.parameters.gravity ? { x: 0, y: -9.81, z: 0 } : { x: 0, y: 0, z: 0 } } } : {}) } }, command, []);
    }
    default:
      return rejected(scene, command, 'INVALID', `command "${command.action}" is not supported by this renderer`);
  }
}

/** Transaction boundary: malformed geometry/limits never mutate the original snapshot. */
export function reduceScene(scene: SceneSnapshot, input: unknown): ReduceOutcome {
  try { return reduceSceneUnchecked(scene, input); }
  catch (error) { return rejected(scene, (input ?? {}) as SceneCommand, 'INVALID', error instanceof Error ? error.message : String(error)); }
}
