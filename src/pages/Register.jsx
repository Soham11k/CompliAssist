import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n/I18nContext';
import './Login.css';

export function Register() {
  const navigate = useNavigate();
  const { register } = useApp();
  const { t } = useI18n();
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.title = `${t('register.title')} · ${t('brand.name')}`;
  }, [t]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      await register({
        name: name.trim(),
        email,
        password,
        confirmPassword,
        rememberMe,
      });
      navigate('/');
    } catch (err) {
      setError(err.message);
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
          <h1 className="text-xl font-bold">{t('register.title')}</h1>
          <p className="text-secondary text-sm mt-1">{t('register.subtitle')}</p>
        </div>

        <form onSubmit={handleSubmit} className="flex-col gap-4">
          <div className="input-group">
            <label htmlFor="reg-name">{t('register.name')}</label>
            <div className="input-wrapper">
              <User className="input-icon" size={20} />
              <input
                id="reg-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('register.namePh')}
                autoComplete="name"
              />
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="reg-email">{t('register.email')}</label>
            <div className="input-wrapper">
              <Mail className="input-icon" size={20} />
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="input-group">
            <label htmlFor="reg-password">{t('register.password')}</label>
            <div className="input-wrapper">
              <Lock className="input-icon" size={20} />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={t('register.passwordPh')}
                autoComplete="new-password"
                required
                minLength={8}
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

          <div className="input-group">
            <label htmlFor="reg-confirm">{t('register.confirm')}</label>
            <div className="input-wrapper">
              <Lock className="input-icon" size={20} />
              <input
                id="reg-confirm"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder={t('register.confirmPh')}
                autoComplete="new-password"
                required
                minLength={8}
              />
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
              <span className="text-secondary">{t('register.remember')}</span>
            </label>
          </div>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" className="btn-primary w-full mt-2" disabled={isSubmitting}>
            {isSubmitting ? t('register.submitting') : t('register.submit')}
          </button>
        </form>

        <p className="login-footnote text-center mt-4">
          {t('register.haveAccount')} <Link to="/login">{t('register.signIn')}</Link>
        </p>
        <p className="login-legal-links">
          <Link to="/privacy">{t('footer.privacy')}</Link>
          <span aria-hidden="true"> · </span>
          <Link to="/terms">{t('footer.terms')}</Link>
        </p>
      </div>
    </div>
  );
}
