import type { AppState } from '../state/navigation';
import type { AppStore } from '../state/app-store';
import { ARClassroomButton } from '../experimental/ar-classroom/ARClassroomButton';

export function TopBar({ state, store, onReset }: { state: AppState; store: AppStore; onReset: () => void }) {
  const { location, world } = state;
  const palace = location.view === 'world' ? undefined : world.palaces.find((p) => p.id === location.palaceId);
  const room = location.view === 'room' ? palace?.rooms.find((r) => r.id === location.roomId) : undefined;

  return (
    <header className="mp-topbar">
      {location.view !== 'world' && (
        <button type="button" className="mp-icon-button" aria-label="Back" onClick={() => store.run('NAVIGATE_BACK')}>
          ←
        </button>
      )}
      <nav className="mp-breadcrumb" aria-label="Location">
        <button type="button" className="mp-crumb" onClick={() => store.run('NAVIGATE_TO_WORLD')} aria-current={location.view === 'world'}>
          ✦ Memory Palace
        </button>
        {palace && (
          <>
            <span className="mp-crumb-sep">›</span>
            <button type="button" className="mp-crumb" onClick={() => store.run('SELECT_PALACE', { target: palace.id })} aria-current={location.view === 'palace'}>
              {palace.name}
            </button>
          </>
        )}
        {room && (
          <>
            <span className="mp-crumb-sep">›</span>
            <span className="mp-crumb mp-crumb--current" aria-current>
              {room.title}
            </span>
          </>
        )}
      </nav>
      <ARClassroomButton />
      <button type="button" className="mp-icon-button mp-icon-button--quiet" title="Reset demo world" aria-label="Reset demo world" onClick={onReset}>
        ↺
      </button>
    </header>
  );
}
