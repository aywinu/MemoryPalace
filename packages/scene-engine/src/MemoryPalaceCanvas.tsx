import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, AdaptiveDpr } from '@react-three/drei';
import type { Location, SceneSnapshot, WorldState } from '@memory-palace/shared';
import { WorldView } from './world/WorldView';
import { LearningRoom } from './rooms/LearningRoom';
import { CameraRig } from './cameras/CameraRig';
import { cameraGoalFor, type CameraGoal } from './cameras/camera-goals';
import { VoiceCameraController } from './cameras/VoiceCameraController';
import type { CameraRequest } from '@memory-palace/shared';
import { OrientationCamera } from './cameras/OrientationCamera';
import type { OrientationSample } from './cameras/orientation';
import { RoomTransition } from './animations/RoomTransition';
import { getTheme } from './palaces/themes';
import { ModelFallback } from './models/Model';
import { Atmosphere } from './world/Atmosphere';
import { PostEffects } from './world/PostEffects';
import { CAMERA_TIMINGS, reducedMotion } from './cameras/camera-director';
import { ACESFilmicToneMapping, NoToneMapping } from 'three';
import type { GuideState } from './characters/guide-behavior';

/**
 * The one component the app mounts. Fully controlled: it renders whatever
 * world / location / scene it is given and reports taps through callbacks.
 * It never mutates app state itself (Zihao's store is authoritative).
 */
export interface MemoryPalaceCanvasProps {
  world: WorldState;
  location: Location;
  /** Snapshot of the room on screen (from the SceneController). */
  scene: SceneSnapshot;
  onSelectPalace: (palaceId: string) => void;
  onSelectRoom: (palaceId: string, roomId: string) => void;
  /** 'orientation' only applies in room view (phone becomes a window into the room). */
  cameraMode?: 'orbit' | 'orientation';
  orientation?: RefObject<OrientationSample | null>;
  /** 'low' drops shadows and caps pixel ratio for weaker phones. */
  quality?: 'high' | 'low';
  /** Zihao: map voice agent `speaking` events to 'speaking', barge-in to
   * 'listening', and pending responses to 'thinking'. No voice dependency here. */
  guideState?: GuideState;
  /** Play the 2.5 s establishing shot on first world mount. Any pointer input skips it. */
  cinematicIntro?: boolean;
  cameraRequest?: CameraRequest | undefined;
}

const SKY = { world: '#bfe6ff', room: '#f7efe2' };

/** Lives inside <Canvas> so it can read the viewport aspect ratio. */
function AspectAwareRig({ goalKey, location, world, roomTarget, departing, displayLocation, intro, requestId }: { goalKey: string; location: Location; world: WorldState; roomTarget: SceneSnapshot['cameraTarget']; departing: boolean; displayLocation: Location; intro: boolean; requestId?: string | undefined }) {
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const lastDoor = useRef<CameraGoal['doorway']>(undefined);
  const phase = departing ? location.view === 'room' ? 'door-in' : 'door-out' : 'settled';
  const goal = useMemo(() => {
    const result = cameraGoalFor(location, world, roomTarget, aspect);
    if (result.doorway) lastDoor.current = result.doorway.clone();
    else if (lastDoor.current) result.doorway = lastDoor.current;
    if (phase === 'door-in' && result.doorway) {
      result.position.copy(result.doorway);
      result.target.copy(result.doorway); result.target.z -= 3; result.target.y -= 0.2;
      result.fov = 34;
    } else if (phase === 'door-out') {
      const room = cameraGoalFor(displayLocation, world, undefined, aspect);
      room.position.z += 2; room.position.y += 0.4; room.fov = 49;
      return room;
    }
    return result;
  }, [location, world, roomTarget, aspect, phase, displayLocation]);
  return <CameraRig goalKey={goalKey} goal={goal} enabled phase={phase} intro={intro} requestId={requestId} />;
}

export function MemoryPalaceCanvas({
  world,
  location,
  scene,
  onSelectPalace,
  onSelectRoom,
  cameraMode = 'orbit',
  orientation,
  quality = 'high',
  guideState = 'idle',
  cinematicIntro = true,
  cameraRequest,
}: MemoryPalaceCanvasProps) {
  // Renderer-only history survives world unmounts without retaining island GPU resources.
  const moduleHistory = useRef(new Map<string, ReadonlySet<string>>());
  const tileHistory = useRef(new Map<string, ReadonlySet<string>>());
  useEffect(() => {
    const ids = new Set(world.palaces.map((palace) => palace.id));
    for (const id of moduleHistory.current.keys()) if (!ids.has(id)) moduleHistory.current.delete(id);
    for (const id of tileHistory.current.keys()) if (!ids.has(id)) tileHistory.current.delete(id);
  }, [world.palaces]);
  // Display state only: the app/voice location remains fully authoritative.
  // The outgoing scene survives for the door approach; timers cancel on rapid navigation.
  const [displayLocation, setDisplayLocation] = useState(location);
  const departing = (location.view === 'room') !== (displayLocation.view === 'room');
  useEffect(() => {
    if (!departing || reducedMotion()) { setDisplayLocation(location); return; }
    const timer = setTimeout(() => setDisplayLocation(location), CAMERA_TIMINGS.door * 1000);
    return () => clearTimeout(timer);
  }, [location, departing]);
  const inRoom = displayLocation.view === 'room';
  const lastRoomScene = useRef(scene);
  if (location.view === 'room' && displayLocation.view === 'room' && location.roomId === displayLocation.roomId) lastRoomScene.current = scene;
  const visibleScene = departing && inRoom ? lastRoomScene.current : scene;
  const palace = displayLocation.view === 'world' ? undefined : world.palaces.find((p) => p.id === displayLocation.palaceId);
  const room = displayLocation.view === 'room' ? palace?.rooms.find((r) => r.id === displayLocation.roomId) : undefined;
  const theme = getTheme(palace?.theme ?? 'generic');
  const useOrientation = inRoom && !departing && cameraMode === 'orientation' && !!orientation && !cameraRequest;

  const cameraLocation = departing ? displayLocation : location;
  const goalKey = cameraLocation.view === 'world' ? 'world' : cameraLocation.view === 'palace' ? `palace:${cameraLocation.palaceId}` : `room:${cameraLocation.roomId}`;
  const focus = useMemo(() => displayLocation.view === 'palace' ? cameraGoalFor(displayLocation, world).target : undefined, [displayLocation, world]);

  return (
    <Canvas
      shadows={quality === 'high'}
      dpr={quality === 'high' ? [1, 2] : [1, 1.25]}
      camera={{ position: [0, 15, 25], fov: 45, near: 0.1, far: 500 }}
      gl={{ antialias: quality === 'low', powerPreference: 'high-performance', toneMapping: quality === 'high' ? NoToneMapping : ACESFilmicToneMapping }}
      onPointerMissed={() => (document.body.style.cursor = '')}
    >
      <color attach="background" args={[inRoom ? SKY.room : SKY.world]} />
      <Atmosphere inRoom={inRoom} low={quality === 'low'} preset={world.timeOfDay ?? 'golden'} />
      {quality === 'high' && <ModelFallback fallback={null}><PostEffects focus={focus} /></ModelFallback>}

      <Suspense fallback={null}>
        {displayLocation.view === 'room' ? (
          <LearningRoom night={world.timeOfDay === 'night' || world.timeOfDay === 'dusk'} key={displayLocation.roomId} scene={visibleScene} theme={theme} title={room?.title ?? 'Room'} guideState={guideState} quality={quality} />
        ) : (
          <WorldView world={world} location={displayLocation} onSelectPalace={onSelectPalace} onSelectRoom={onSelectRoom} quality={quality} moduleHistory={moduleHistory.current} tileHistory={tileHistory.current} />
        )}
      </Suspense>

      {useOrientation ? (
        <OrientationCamera sample={orientation!} />
      ) : (
        <>
          <OrbitControls
            makeDefault
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            minDistance={departing ? 0.5 : inRoom ? 3 : 6}
            maxDistance={inRoom ? 14 : 95}
            maxPolarAngle={inRoom ? Math.PI * 0.48 : Math.PI * 0.45}
          />
          <AspectAwareRig goalKey={goalKey} location={location} world={world} roomTarget={inRoom ? scene.cameraTarget : undefined} departing={departing} displayLocation={displayLocation} intro={cinematicIntro} requestId={cameraRequest?.id} />
          <VoiceCameraController ready={!departing && displayLocation === location} request={cameraRequest} world={world} location={displayLocation} snapshot={visibleScene} />
        </>
      )}
      <RoomTransition inRoom={inRoom} departing={departing} />
      <AdaptiveDpr pixelated={false} />
    </Canvas>
  );
}
