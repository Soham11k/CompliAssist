import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n/I18nContext';
import './Login.css';

export function Login() {
  const navigate = useNavigate();
  const { login } = useApp();
  const { t } = useI18n();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.title = `${t('login.title')} · ${t('brand.name')}`;
  }, [t]);

  async function handleLogin(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      await login({ email, password, rememberMe });
      navigate('/');
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="login-container">
      <div className="card login-card">
        <div className="logo justify-center mb-6">
          <div className="logo-mark large">CA</div>
          <h2 className="text-2xl">{t('brand.name')}</h2>
        </div>

        <div className="text-center mb-6">
          <h1 className="text-xl font-bold">{t('login.title')}</h1>
          <p className="text-secondary text-sm mt-1">{t('login.subtitle')}</p>
        </div>

        <form onSubmit={handleLogin} className="flex-col gap-4">
          <div className="input-group">
            <label htmlFor="email">{t('login.email')}</label>
            <div className="input-wrapper">
              <Mail className="input-icon" size={20} />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="password">{t('login.password')}</label>
            <div className="input-wrapper">
              <Lock className="input-icon" size={20} />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="custom-checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
              />
              <span className="text-secondary">{t('login.remember')}</span>
            </label>
          </div>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" className="btn-primary w-full mt-2" disabled={isSubmitting}>
            {isSubmitting ? t('login.submitting') : t('login.submit')}
          </button>
        </form>

        <p className="login-footnote">
          {t('login.registerPrompt')} <Link to="/register">{t('login.registerLink')}</Link>
          <span className="text-secondary"> · </span>
          {t('login.passwordReset')}
        </p>
        <p className="login-readme-hint">{t('login.evalHint')}</p>
        {import.meta.env.DEV ? (
          <details className="login-dev-hint">
            <summary>{t('login.devSummary')}</summary>
            <p>{t('login.devBundled')}</p>
          </details>
        ) : null}
        <p className="login-legal-links">
          <Link to="/privacy">{t('footer.privacy')}</Link>
          <span aria-hidden="true"> · </span>
          <Link to="/terms">{t('footer.terms')}</Link>
        </p>
      </div>
    </div>
  );
}
