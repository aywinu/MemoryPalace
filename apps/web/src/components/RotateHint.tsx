import { useState } from 'react';

const DISMISS_KEY = 'memory-palace:rotate-hint-dismissed';

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Asks phone users to turn the device sideways. Browsers cannot reliably lock
 * orientation (iOS never allows it), so this is a hint, not a lock. Only shown
 * by CSS on narrow touch screens in portrait; it can be dismissed per session.
 */
export function RotateHint() {
  const [dismissed, setDismissed] = useState(wasDismissed);
  if (dismissed) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* storage blocked: hide for this render tree only */
    }
    setDismissed(true);
  };

  return (
    <div className="mp-rotate" role="dialog" aria-label="Turn your phone sideways">
      <div className="mp-rotate__icon" aria-hidden>
        📱
      </div>
      <p className="mp-rotate__title">Turn your phone sideways</p>
      <p className="mp-rotate__text">Memory Palace is made for landscape.</p>
      <button type="button" className="mp-button mp-button--ghost" onClick={dismiss}>
        Continue in portrait
      </button>
    </div>
  );
}
