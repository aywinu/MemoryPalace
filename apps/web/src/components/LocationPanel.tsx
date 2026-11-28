import { useState, type FormEvent } from 'react';
import { deriveBuildingConfig, type RoomStatus } from '@memory-palace/shared';
import type { AppState } from '../state/navigation';
import type { AppStore } from '../state/app-store';

/** Touch/mouse fallback for every navigation + management action (same store.run path as voice). */
export function LocationPanel({ state, store, open, onToggle }: { state: AppState; store: AppStore; open: boolean; onToggle: () => void }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { location, world } = state;
  const palace = location.view === 'world' ? undefined : world.palaces.find((p) => p.id === location.palaceId);
  const room = location.view === 'room' ? palace?.rooms.find((r) => r.id === location.roomId) : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name) return;
    const result = location.view === 'world' ? store.run('CREATE_PALACE', { name }) : store.run('CREATE_ROOM', { title: name, enterRoom: false });
    setError(result.ok ? null : (result.error?.message ?? 'Could not create'));
    if (result.ok) setDraft('');
  };

  return (
    <aside className={`mp-panel${open ? ' mp-panel--open' : ''}`} aria-label="Palaces and rooms">
      <button type="button" className="mp-panel__toggle" onClick={onToggle} aria-expanded={open}>
        {open ? '✕' : location.view === 'world' ? '🏛 Palaces' : location.view === 'palace' ? '🚪 Rooms' : 'ℹ︎ Room'}
      </button>
      {open && (
        <div className="mp-panel__body">
          {location.view === 'world' && (
            <>
              <h2 className="mp-panel__title">Your palaces</h2>
              <ul className="mp-list">
                {world.palaces.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="mp-list__item" onClick={() => store.run('SELECT_PALACE', { target: p.id })}>
                      <span className={`mp-swatch mp-swatch--${p.theme}`} />
                      <span className="mp-list__name">{p.name}</span>
                      <span className="mp-list__meta">
                        {p.rooms.length} rooms · lvl {deriveBuildingConfig(p).growthLevel}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {location.view === 'palace' && palace && (
            <>
              <h2 className="mp-panel__title">{palace.name} rooms</h2>
              <ul className="mp-list">
                {palace.rooms.map((r) => (
                  <li key={r.id}>
                    <button type="button" className="mp-list__item" onClick={() => store.run('SELECT_ROOM', { target: r.id })}>
                      <span className={`mp-dot mp-dot--${r.status}`} />
                      <span className="mp-list__name">{r.title}</span>
                      <span className="mp-list__meta">{r.status.replace('_', ' ')}</span>
                    </button>
                  </li>
                ))}
                {palace.rooms.length === 0 && <li className="mp-empty">No rooms yet — create one below or ask the guide.</li>}
              </ul>
            </>
          )}

          {location.view === 'room' && room && (
            <>
              <h2 className="mp-panel__title">{room.title}</h2>
              <p className="mp-muted">{room.topic}</p>
              {room.keyConcepts.length > 0 && (
                <div className="mp-tags">
                  {room.keyConcepts.map((concept) => (
                    <span key={concept} className="mp-tag">
                      {concept}
                    </span>
                  ))}
                </div>
              )}
              <label className="mp-field">
                <span>Progress</span>
                <select value={room.status} onChange={(event) => store.run('SET_ROOM_STATUS', { status: event.target.value as RoomStatus })}>
                  <option value="new">New</option>
                  <option value="in_progress">In progress</option>
                  <option value="completed">Completed ✓</option>
                </select>
              </label>
              <button type="button" className="mp-button" onClick={() => store.run('SAVE_ROOM_PROGRESS', { captureCurrentScene: true })}>
                Save this visualization
              </button>
            </>
          )}

          {location.view !== 'room' && (
            <form className="mp-create" onSubmit={submit}>
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={location.view === 'world' ? 'New palace, e.g. Biology' : 'New room, e.g. Photosynthesis'}
                maxLength={60}
                aria-label={location.view === 'world' ? 'New palace name' : 'New room title'}
              />
              <button type="submit" className="mp-button">
                + Add
              </button>
            </form>
          )}
          {error && <p className="mp-error">{error}</p>}
        </div>
      )}
    </aside>
  );
}
