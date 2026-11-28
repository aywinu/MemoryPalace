// Seconds in public/session.mp4 (real GPT-Live take, 2026-11-28). Learner lines land at
// ~16.2 (Mathematics), 26.1 (multiplication), 52.9 (save), 64.6 (snowy island), 84.5 (decorate).
export interface Cut { from: number; to: number; say?: string; sayAt?: number; callout?: string; calloutAt?: number; calloutIcon?: string; calloutAccent?: string; zoom?: number }
export const INTRO_WORLD_AT = 3;
export const TOUR_AT = 97;
export const CUTS: Cut[] = [
  { from: 15.6, to: 25.2, say: 'Take me to Mathematics.', sayAt: 10, callout: 'Voice navigation', calloutAt: 120, calloutIcon: '🧭' },
  { from: 25.8, to: 31.0, say: "Let's learn multiplication.", sayAt: 6 },
  { from: 45.2, to: 52.6, callout: 'Builds the lesson in 3D, live', calloutAt: 10, calloutIcon: '🧺', calloutAccent: '#ffd27a' },
  { from: 52.6, to: 58.4, say: 'Save this as a new room.', sayAt: 6, callout: 'Every lesson becomes a room', calloutAt: 70, calloutIcon: '🚪' },
  { from: 64.3, to: 70.6, say: 'Create a snowy Biology island with a windmill.', sayAt: 6 },
  { from: 72.0, to: 84.2, callout: 'Creates islands by voice', calloutAt: 30, calloutIcon: '❄️', calloutAccent: '#12b886', zoom: 1.04 },
  { from: 84.3, to: 95.5, say: 'Decorate it with trees and a fountain.', sayAt: 6, callout: 'Decorates your world', calloutAt: 120, calloutIcon: '🌲' },
];
// Andrés' phone demo (andres.mp4, silent screen recording): smooth sub-clips.
export const PHONE_CUTS: Array<{ from: number; to: number }> = [
  { from: 0.6, to: 7.6 },
  { from: 11.0, to: 17.5 },
  { from: 22.5, to: 31.5 },
];
