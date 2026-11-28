import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/global.css';

// No <StrictMode>: its dev-only mount→unmount→remount orphans the first drei <Html>
// label root ("Attempted to synchronously unmount a root while React was already
// rendering"), which hid the first palace tag and crashed labels on spawn.
// EXPERIMENTAL: /ar-classroom is a separate, lazily-loaded full-screen page. Everything else is unchanged.
const ARClassroomPage = lazy(() => import('./experimental/ar-classroom/ARClassroomPage'));
const SpectatorPage = lazy(() => import('./experimental/ar-classroom/spectator/SpectatorPage'));
const path = window.location.pathname.replace(/\/+$/, '');
const isAR = path === '/ar-classroom';
const isSpectator = path === '/ar-classroom/spectate';

createRoot(document.getElementById('root')!).render(
  isAR || isSpectator ? (
    <Suspense fallback={null}>{isSpectator ? <SpectatorPage /> : <ARClassroomPage />}</Suspense>
  ) : (
    <App />
  ),
);
