import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/global.css';

// No <StrictMode>: its dev-only mount→unmount→remount orphans the first drei <Html>
// label root ("Attempted to synchronously unmount a root while React was already
// rendering"), which hid the first palace tag and crashed labels on spawn.
createRoot(document.getElementById('root')!).render(<App />);
