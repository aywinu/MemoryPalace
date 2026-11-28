import { useSyncExternalStore } from 'react';
import type { SceneSnapshot } from '@memory-palace/shared';
import type { SceneController } from '@memory-palace/scene-engine/core';
import type { AppStore, SaveStatus } from '../state/app-store';
import type { AppState } from '../state/navigation';

export function useAppState(store: AppStore): AppState {
  return useSyncExternalStore(store.subscribe, store.getState);
}

export function useSceneSnapshot(scene: SceneController): SceneSnapshot {
  return useSyncExternalStore(scene.subscribe, scene.getSnapshot);
}

export function useSaveStatus(store: AppStore): SaveStatus {
  return useSyncExternalStore(store.subscribeSaveStatus, store.getSaveStatus);
}
