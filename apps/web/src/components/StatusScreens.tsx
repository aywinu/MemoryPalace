import { Component, type ReactNode } from 'react';

function Mark() {
  return (
    <svg className="mp-screen__mark" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 6l22 12v4H10v-4L32 6z" fill="#8a6fd1" />
      <rect x="14" y="24" width="36" height="22" rx="3" fill="#f4e9ff" />
      <rect x="20" y="30" width="6" height="8" rx="1.5" fill="#ffc857" />
      <rect x="38" y="30" width="6" height="8" rx="1.5" fill="#ffc857" />
      <rect x="29" y="34" width="6" height="12" rx="1.5" fill="#7b61ff" />
      <path d="M8 46h48l-8 10H16L8 46z" fill="#8bc98a" />
    </svg>
  );
}

export function LoadingScreen({ label = 'Opening your palaces…' }: { label?: string }) {
  return (
    <div className="mp-screen" role="status">
      <Mark />
      <h1 className="mp-screen__title">Memory Palace</h1>
      <p className="mp-screen__text">{label}</p>
      <span className="mp-screen__dots" aria-hidden>
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

export function ErrorScreen({ error }: { error: Error }) {
  return (
    <div className="mp-screen mp-screen--error" role="alert">
      <Mark />
      <h1 className="mp-screen__title">Something went wrong</h1>
      <p className="mp-screen__text">{error.message}</p>
      <button type="button" className="mp-button" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}

/**
 * Catches render errors (e.g. a model or label failing) so one bad object never
 * takes down the app. With `autoRecover`, it remounts its children (fresh 3D
 * scene, same app state) up to 3 times per 20 s before showing the fallback.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; fallback: (error: Error) => ReactNode; autoRecover?: boolean },
  { error: Error | null; generation: number }
> {
  state: { error: Error | null; generation: number } = { error: null, generation: 0 };
  private recoveries: number[] = [];
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('[ErrorBoundary] recovered from render error', error);
    if (!this.props.autoRecover) return;
    const now = Date.now();
    this.recoveries = this.recoveries.filter((t) => now - t < 20_000);
    if (this.recoveries.length >= 3) return;
    this.recoveries.push(now);
    setTimeout(() => this.setState((s) => ({ error: null, generation: s.generation + 1 })), 250);
  }
  render() {
    if (this.state.error && !(this.props.autoRecover && this.recoveries.length < 3 && Date.now() - (this.recoveries.at(-1) ?? 0) < 1000)) {
      return this.props.fallback(this.state.error);
    }
    if (this.state.error) return null;
    return <div key={this.state.generation} style={{ display: 'contents' }}>{this.props.children}</div>;
  }
}
