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
