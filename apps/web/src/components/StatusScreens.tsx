import { Component, type ReactNode } from 'react';

export function LoadingScreen({ label = 'Opening your palaces…' }: { label?: string }) {
  return (
    <div className="mp-screen" role="status">
      <div className="mp-screen__logo">✦</div>
      <p>{label}</p>
    </div>
  );
}

export function ErrorScreen({ error }: { error: Error }) {
  return (
    <div className="mp-screen mp-screen--error" role="alert">
      <h1>Something went wrong</h1>
      <p>{error.message}</p>
      <button type="button" className="mp-button" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}

/** Catches render errors (e.g. WebGL unavailable) so the UI can explain instead of going blank. */
export class ErrorBoundary extends Component<{ children: ReactNode; fallback: (error: Error) => ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? this.props.fallback(this.state.error) : this.props.children;
  }
}
