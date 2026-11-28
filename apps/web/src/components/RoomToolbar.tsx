import { useEffect, useState } from 'react';
import type { useDeviceOrientation } from '../mobile/useDeviceOrientation';
import type { AppStore } from '../state/app-store';
import { IconCompass, IconRecenter, IconSave } from './icons';

type Orientation = ReturnType<typeof useDeviceOrientation>;

/** Room rail (top-right): save the lesson, optional phone-orientation camera ("look around", not AR), recenter. */
export function RoomToolbar({ orientation, store }: { orientation: Orientation; store: AppStore }) {
  const active = orientation.status === 'active';
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const save = () => {
    const result = store.run('SAVE_ROOM_PROGRESS', { captureCurrentScene: true });
    setToast(result.ok ? 'Saved to this room' : (result.error?.message ?? 'Could not save'));
  };

  const message = toast ?? orientation.message;

  return (
    <div className="mp-rail">
      <button type="button" className="mp-round" onClick={save} aria-label="Save this visualization" title="Save this visualization">
        <IconSave />
      </button>
      <button
        type="button"
        className={`mp-round${active ? ' mp-round--active' : ''}`}
        onClick={() => (active ? orientation.stop() : void orientation.start())}
        aria-pressed={active}
        aria-label={active ? 'Stop looking around' : 'Look around by moving your phone'}
        title="Move your phone to look around the room (not AR)"
      >
        <IconCompass />
      </button>
      {active && (
        <button type="button" className="mp-round" onClick={orientation.calibrate} aria-label="Recenter view" title="Recenter">
          <IconRecenter />
        </button>
      )}
      {message && (
        <p className="mp-rail__toast" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
