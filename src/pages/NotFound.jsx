import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import './NotFound.css';

export function NotFound() {
  useEffect(() => {
    document.title = 'Page not found · CompliAssist';
  }, []);
  return (
    <div className="not-found">
      <div className="not-found-card card">
        <p className="not-found-code">404</p>
        <h1>Page not found</h1>
        <p className="text-secondary">
          The address may be incorrect or the page may have been moved. Use the navigation menu or return home.
        </p>
        <div className="not-found-actions">
          <Link to="/" className="btn-primary">
            Back to dashboard
          </Link>
          <Link to="/login" className="btn-secondary">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
