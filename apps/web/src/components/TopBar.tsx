import type { AppState } from '../state/navigation';
import type { AppStore } from '../state/app-store';
import { useSaveStatus } from '../hooks/useStores';
import { IconAlert, IconBack, IconClose, IconLayers } from './icons';
import { ARClassroomButton } from '../experimental/ar-classroom/ARClassroomButton';

interface TopBarProps {
  state: AppState;
  store: AppStore;
  panelOpen: boolean;
  onTogglePanel: () => void;
  compact: boolean;
}

/**
 * Location chip: back, where you are, and the navigator toggle. Phones in
 * landscape show only the current place (with its parent as a small eyebrow);
 * wider screens get the full breadcrumb.
 */
export function TopBar({ state, store, panelOpen, onTogglePanel, compact }: TopBarProps) {
  const { location, world } = state;
  const saveStatus = useSaveStatus(store);
  const palace = location.view === 'world' ? undefined : world.palaces.find((p) => p.id === location.palaceId);
  const room = location.view === 'room' ? palace?.rooms.find((r) => r.id === location.roomId) : undefined;

  const title = room?.title ?? palace?.name ?? 'Memory Palace';
  const eyebrow = room ? `${palace?.name ?? ''} palace` : palace ? 'Palace' : 'Your world';

  return (
    <header className="mp-topbar">
      {location.view !== 'world' && (
        <button type="button" className="mp-round" aria-label="Back" title="Back" onClick={() => store.run('NAVIGATE_BACK')}>
          <IconBack />
        </button>
      )}

      {compact ? (
        <div className="mp-where" aria-live="polite">
          <span className="mp-where__eyebrow">{eyebrow}</span>
          <span className="mp-where__title">{title}</span>
        </div>
      ) : (
        <nav className="mp-breadcrumb" aria-label="Location">
          <button type="button" className="mp-crumb" onClick={() => store.run('NAVIGATE_TO_WORLD')} aria-current={location.view === 'world'}>
            <span className="mp-brand-mark" aria-hidden>
              ✦
            </span>
            Memory Palace
          </button>
          {palace && (
            <>
              <span className="mp-crumb-sep" aria-hidden>
                ›
              </span>
              <button type="button" className="mp-crumb" onClick={() => store.run('SELECT_PALACE', { target: palace.id })} aria-current={location.view === 'palace'}>
                {palace.name}
              </button>
            </>
          )}
          {room && (
            <>
              <span className="mp-crumb-sep" aria-hidden>
                ›
              </span>
              <span className="mp-crumb mp-crumb--current" aria-current>
                {room.title}
              </span>
            </>
          )}
        </nav>
      )}

      <ARClassroomButton />

      {saveStatus === 'error' && (
        <span className="mp-save-error" role="alert" title="Your browser blocked saving (storage full or private mode). Changes will be lost on reload.">
          <IconAlert size={16} />
          {!compact && 'Not saved'}
        </span>
      )}

      <button
        type="button"
        className={`mp-round${panelOpen ? ' mp-round--active' : ''}`}
        onClick={onTogglePanel}
        aria-expanded={panelOpen}
        aria-label={panelOpen ? 'Close navigator' : location.view === 'room' ? 'Room details' : location.view === 'palace' ? 'Rooms' : 'Palaces'}
        title={location.view === 'room' ? 'Room details' : location.view === 'palace' ? 'Rooms' : 'Palaces'}
      >
        {panelOpen ? <IconClose /> : <IconLayers />}
      </button>
    </header>
  );
}
