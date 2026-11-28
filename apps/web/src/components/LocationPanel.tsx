import { useState, type FormEvent } from 'react';
import { deriveBuildingConfig, type RoomStatus } from '@memory-palace/shared';
import type { AppState } from '../state/navigation';
import type { AppStore } from '../state/app-store';
import { IconChevron, IconClose, IconPlus, IconReset, IconSave } from './icons';

const STATUS_LABEL: Record<RoomStatus, string> = { new: 'New', in_progress: 'Learning', completed: 'Done' };
const STATUS_ORDER: RoomStatus[] = ['new', 'in_progress', 'completed'];
const MAX_GROWTH = 10;

interface PanelProps {
  state: AppState;
  store: AppStore;
  open: boolean;
  onClose: () => void;
  onReset: () => void;
}

/** Navigator sheet: touch/mouse fallback for every navigation + management action (same store.run path as voice). */
export function LocationPanel({ state, store, open, onClose, onReset }: PanelProps) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const { location, world } = state;
  const palace = location.view === 'world' ? undefined : world.palaces.find((p) => p.id === location.palaceId);
  const room = location.view === 'room' ? palace?.rooms.find((r) => r.id === location.roomId) : undefined;

  if (!open) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name) return;
    const result = location.view === 'world' ? store.run('CREATE_PALACE', { name }) : store.run('CREATE_ROOM', { title: name, enterRoom: false });
    setError(result.ok ? null : (result.error?.message ?? 'Could not create'));
    if (result.ok) setDraft('');
  };

  const saveVisualization = () => {
    const result = store.run('SAVE_ROOM_PROGRESS', { captureCurrentScene: true });
    setError(result.ok ? null : (result.error?.message ?? 'Could not save'));
    if (result.ok) setSavedAt(room?.id ?? null);
  };

  const heading = location.view === 'world' ? 'Your palaces' : location.view === 'palace' ? `${palace?.name ?? ''} rooms` : (room?.title ?? 'Room');

  return (
    <aside className="mp-sheet mp-glass" aria-label="Navigator">
      <header className="mp-sheet__header">
        <h2 className="mp-sheet__title">{heading}</h2>
        <button type="button" className="mp-round mp-round--flat" onClick={onClose} aria-label="Close navigator">
          <IconClose />
        </button>
      </header>

      <div className="mp-sheet__body">
        {location.view === 'world' && (
          <ul className="mp-list">
            {world.palaces.map((p) => {
              const growth = deriveBuildingConfig(p).growthLevel;
              return (
                <li key={p.id}>
                  <button type="button" className="mp-row" onClick={() => store.run('SELECT_PALACE', { target: p.id })}>
                    <span className={`mp-swatch mp-swatch--${p.theme}`} aria-hidden />
                    <span className="mp-row__main">
                      <span className="mp-row__name">{p.name}</span>
                      <span className="mp-row__meta">
                        {p.rooms.length} {p.rooms.length === 1 ? 'room' : 'rooms'} · level {growth}
                      </span>
                      <span className="mp-meter" aria-hidden>
                        <span className="mp-meter__fill" style={{ width: `${(growth / MAX_GROWTH) * 100}%` }} />
                      </span>
                    </span>
                    <IconChevron size={18} className="mp-row__chevron" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {location.view === 'palace' && palace && (
          <ul className="mp-list">
            {palace.rooms.map((r) => (
              <li key={r.id}>
                <button type="button" className="mp-row" onClick={() => store.run('SELECT_ROOM', { target: r.id })}>
                  <span className={`mp-dot mp-dot--${r.status}`} aria-hidden />
                  <span className="mp-row__main">
                    <span className="mp-row__name">{r.title}</span>
                    <span className="mp-row__meta">{STATUS_LABEL[r.status]}</span>
                  </span>
                  <IconChevron size={18} className="mp-row__chevron" />
                </button>
              </li>
            ))}
            {palace.rooms.length === 0 && <li className="mp-empty">No rooms yet. Create one below or ask the guide.</li>}
          </ul>
        )}

        {location.view === 'room' && room && (
          <div className="mp-room-info">
            {room.topic && <p className="mp-muted">{room.topic}</p>}
            {room.keyConcepts.length > 0 && (
              <div className="mp-tags">
                {room.keyConcepts.map((concept) => (
                  <span key={concept} className="mp-tag">
                    {concept}
                  </span>
                ))}
              </div>
            )}
            <div className="mp-field">
              <span className="mp-field__label" id="mp-progress-label">
                Progress
              </span>
              <div className="mp-segmented" role="radiogroup" aria-labelledby="mp-progress-label">
                {STATUS_ORDER.map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="radio"
                    aria-checked={room.status === status}
                    className={`mp-segmented__item${room.status === status ? ' mp-segmented__item--on' : ''}`}
                    onClick={() => store.run('SET_ROOM_STATUS', { status })}
                  >
                    {STATUS_LABEL[status]}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" className="mp-button mp-button--block" onClick={saveVisualization}>
              <IconSave size={18} />
              {savedAt === room.id ? 'Saved — save again' : 'Save this visualization'}
            </button>
          </div>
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
            <button type="submit" className="mp-round mp-round--accent" aria-label={location.view === 'world' ? 'Add palace' : 'Add room'}>
              <IconPlus />
            </button>
          </form>
        )}
        {error && (
          <p className="mp-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <footer className="mp-sheet__footer">
        <button type="button" className="mp-link" onClick={onReset}>
          <IconReset size={16} />
          Reset demo world
        </button>
      </footer>
    </aside>
  );
}
