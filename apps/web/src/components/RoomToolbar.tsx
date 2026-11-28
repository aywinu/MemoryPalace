import type { useDeviceOrientation } from '../mobile/useDeviceOrientation';

type Orientation = ReturnType<typeof useDeviceOrientation>;

/** Room-only controls: optional phone-orientation camera ("look around"), recenter. */
export function RoomToolbar({ orientation }: { orientation: Orientation }) {
  const active = orientation.status === 'active';
  return (
    <div className="mp-room-toolbar">
      <button
        type="button"
        className={`mp-button${active ? '' : ' mp-button--ghost'}`}
        onClick={() => (active ? orientation.stop() : void orientation.start())}
        title="Move your phone to look around the room (not AR)"
      >
        {active ? '📱 Look-around on' : '📱 Look around'}
      </button>
      {active && (
        <button type="button" className="mp-button mp-button--ghost" onClick={orientation.calibrate}>
          ⟲ Recenter
        </button>
      )}
      {orientation.message && <p className="mp-hint">{orientation.message}</p>}
    </div>
  );
}
