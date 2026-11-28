import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/global.css';

// EXPERIMENTAL: /ar-classroom is a separate, lazily-loaded full-screen page. Everything else is unchanged.
const ARClassroomPage = lazy(() => import('./experimental/ar-classroom/ARClassroomPage'));
const isAR = window.location.pathname.replace(/\/+$/, '') === '/ar-classroom';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isAR ? (
      <Suspense fallback={null}>
        <ARClassroomPage />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
