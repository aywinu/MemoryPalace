import type { SceneSnapshot } from '@memory-palace/shared';
import type { ModelMotion } from '../models/Model';
export type GuideState = 'idle' | 'listening' | 'speaking' | 'thinking';
/** New ids conjure objects; movement/recolouring existing ids does not. */
export function guideReaction(previous: SceneSnapshot | undefined, next: SceneSnapshot | undefined): 'Cheer' | 'Spellcast_Raise' | 'Interact' | null {
  if (!previous || !next || next.revision <= previous.revision) return null;
  if (next.labels.some((label) => !previous.labels.some((old) => old.id === label.id && old.text === label.text))) return 'Cheer';
  if (next.objects.some((object) => !previous.objects.some((old) => old.id === object.id))) return 'Spellcast_Raise';
  if (next.cameraTarget && (next.cameraTarget.x !== previous.cameraTarget?.x || next.cameraTarget.y !== previous.cameraTarget?.y || next.cameraTarget.z !== previous.cameraTarget?.z)) return 'Interact';
  return null;
}
/** Optional out parameter avoids allocations in the guide frame loop. */
export function guideLoop(state: GuideState, elapsed: number, out: ModelMotion = { clip: 'Unarmed_Idle' }): ModelMotion {
  out.clip = state === 'speaking' ? (Math.floor(elapsed / 4) % 2 ? 'Use_Item' : 'Interact') : state === 'thinking' ? 'Spellcasting' : 'Unarmed_Idle';
  out.loop = true; out.speed = state === 'listening' ? 0.65 : state === 'thinking' ? 0.6 : 0.85; out.token = 0;
  return out;
}
export function studentCount(_index: number, _focused: boolean, _hasFocus: boolean): number { return 2; }
