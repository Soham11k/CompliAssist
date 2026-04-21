import { Component } from 'react';
import './ErrorBoundary.css';

/**
 * Catches render errors so a broken route does not blank the entire app.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('CompliAssist render error:', error, info?.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary">
          <div className="error-boundary-card card">
            <h1>Something went wrong</h1>
            <p className="text-secondary">
              This page hit an unexpected error. You can reload the application or return to the dashboard.
            </p>
            {import.meta.env.DEV && this.state.error?.message ? (
              <pre className="error-boundary-trace">{this.state.error.message}</pre>
            ) : null}
            <div className="error-boundary-actions">
              <button type="button" className="btn-primary" onClick={() => window.location.assign('/')}>
                Go to dashboard
              </button>
              <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
