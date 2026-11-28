import { useMemo, useState, useSyncExternalStore } from 'react';
import { MemoryPalaceCanvas } from '@memory-palace/scene-engine';
import { useRuntime } from '../hooks/useRuntime';
import { useAppState, useSceneSnapshot } from '../hooks/useStores';
import { useVoiceAgent } from '../hooks/useVoiceAgent';
import { useDeviceOrientation } from '../mobile/useDeviceOrientation';
import { detectQuality, isTouchDevice } from '../mobile/device';
import { TopBar } from '../components/TopBar';
import { LocationPanel } from '../components/LocationPanel';
import { AgentDock } from '../components/AgentDock';
import { RoomToolbar } from '../components/RoomToolbar';
import { RotateHint } from '../components/RotateHint';
import { ErrorBoundary, ErrorScreen, LoadingScreen } from '../components/StatusScreens';
import type { Runtime } from '../integrations/runtime';

export function App() {
  const { runtime, error } = useRuntime();
  if (error) return <ErrorScreen error={error} />;
  if (!runtime) return <LoadingScreen />;
  return <Shell runtime={runtime} />;
}

function Shell({ runtime }: { runtime: Runtime }) {
  const { store, scene, agent } = runtime;
  const state = useAppState(store);
  const snapshot = useSceneSnapshot(scene);
  const cameraRequest = useSyncExternalStore(store.subscribe, store.getCameraRequest);
  const voice = useVoiceAgent(agent);
  const orientation = useDeviceOrientation();
  const quality = useMemo(detectQuality, []);
  const [panelOpen, setPanelOpen] = useState(() => !isTouchDevice());

  const inRoom = state.location.view === 'room';
  const orientationActive = inRoom && orientation.status === 'active';

  return (
    <div className="mp-app">
      <div className="mp-canvas">
        <ErrorBoundary autoRecover fallback={(err) => <ErrorScreen error={new Error(`3D view failed: ${err.message}. Does this browser support WebGL?`)} />}>
          <MemoryPalaceCanvas
            world={state.world}
            location={state.location}
            scene={snapshot}
            cameraRequest={cameraRequest}
            onSelectPalace={(palaceId) => store.run('SELECT_PALACE', { target: palaceId })}
            onSelectRoom={(_palaceId, roomId) => store.run('SELECT_ROOM', { target: roomId })}
            cameraMode={orientationActive ? 'orientation' : 'orbit'}
            orientation={orientation.sample}
            quality={quality}
          />
        </ErrorBoundary>
      </div>
      <TopBar
        state={state}
        store={store}
        onReset={() => {
          if (window.confirm('Reset the demo world? Your palaces and rooms will be restored to the sample set.')) void store.resetDemo();
        }}
      />
      <LocationPanel state={state} store={store} open={panelOpen} onToggle={() => setPanelOpen((v) => !v)} />
      {inRoom && <RoomToolbar orientation={orientation} />}
      <AgentDock agent={agent} voice={voice} state={state} />
      <RotateHint />
    </div>
  );
}
