import { Suspense, useMemo, type RefObject } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, AdaptiveDpr } from '@react-three/drei';
import type { Location, SceneSnapshot, WorldState } from '@memory-palace/shared';
import { WorldView } from './world/WorldView';
import { LearningRoom } from './rooms/LearningRoom';
import { CameraRig, cameraGoalFor } from './cameras/CameraRig';
import { OrientationCamera, type OrientationSample } from './cameras/OrientationCamera';
import { getTheme } from './palaces/themes';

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
}

const SKY = { world: '#bfe6ff', room: '#f7efe2' };

/** Lives inside <Canvas> so it can read the viewport aspect ratio. */
function AspectAwareRig({ goalKey, location, world, roomTarget }: { goalKey: string; location: Location; world: WorldState; roomTarget: SceneSnapshot['cameraTarget'] }) {
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const goal = useMemo(() => cameraGoalFor(location, world, roomTarget, aspect), [location, world, roomTarget, aspect]);
  return <CameraRig goalKey={goalKey} goal={goal} enabled />;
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
}: MemoryPalaceCanvasProps) {
  const inRoom = location.view === 'room';
  const palace = location.view === 'world' ? undefined : world.palaces.find((p) => p.id === location.palaceId);
  const room = location.view === 'room' ? palace?.rooms.find((r) => r.id === location.roomId) : undefined;
  const theme = getTheme(palace?.theme ?? 'generic');
  const useOrientation = inRoom && cameraMode === 'orientation' && !!orientation;

  const goalKey = location.view === 'world' ? 'world' : location.view === 'palace' ? `palace:${location.palaceId}` : `room:${location.roomId}`;

  return (
    <Canvas
      shadows={quality === 'high'}
      dpr={quality === 'high' ? [1, 2] : [1, 1.25]}
      camera={{ position: [0, 15, 25], fov: 45, near: 0.1, far: 200 }}
      gl={{ antialias: quality === 'high', powerPreference: 'high-performance' }}
      onPointerMissed={() => (document.body.style.cursor = '')}
    >
      <color attach="background" args={[inRoom ? SKY.room : SKY.world]} />
      {!inRoom && <fog attach="fog" args={[SKY.world, 38, 90]} />}

      <hemisphereLight args={['#ffffff', '#b7d3a8', inRoom ? 0.9 : 1.1]} />
      <directionalLight
        position={inRoom ? [4, 8, 5] : [12, 20, 10]}
        intensity={inRoom ? 1.4 : 1.6}
        color="#fff4e0"
        castShadow={quality === 'high'}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-bias={-0.0005}
      />

      <Suspense fallback={null}>
        {inRoom ? (
          <LearningRoom key={location.roomId} scene={scene} theme={theme} title={room?.title ?? 'Room'} />
        ) : (
          <WorldView world={world} location={location} onSelectPalace={onSelectPalace} onSelectRoom={onSelectRoom} />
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
            minDistance={inRoom ? 3 : 6}
            maxDistance={inRoom ? 14 : 55}
            maxPolarAngle={inRoom ? Math.PI * 0.48 : Math.PI * 0.45}
          />
          <AspectAwareRig goalKey={goalKey} location={location} world={world} roomTarget={inRoom ? scene.cameraTarget : undefined} />
        </>
      )}
      <AdaptiveDpr pixelated={false} />
    </Canvas>
  );
}
