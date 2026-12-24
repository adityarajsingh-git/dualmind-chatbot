import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface State { failed: boolean }

/** Catches render crashes so the user sees a way out instead of a blank page. Saved data is left untouched. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State { return { failed: true }; }

  componentDidCatch(error: Error, info: ErrorInfo) { console.error('DualMind crashed:', error, info.componentStack); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', backgroundColor: '#f8fafc', zIndex: 20000}}>
        <div style={{maxWidth: '420px', backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '24px', textAlign: 'center'}}>
          <h2 style={{margin: '0 0 8px', fontSize: '20px', color: '#1e293b'}}>Something went wrong</h2>
          <p style={{margin: '0 0 16px', fontSize: '14px', color: '#475569'}}>DualMind hit an unexpected error. Your saved chats, applications and tickets are still on this device. Reloading usually fixes it.</p>
          <button onClick={() => window.location.reload()} style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Reload</button>
        </div>
      </div>
    );
  }
}
