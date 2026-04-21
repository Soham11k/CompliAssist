/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { normalizeLanguageSelectValue, resolveUserLocale } from '../utils/localeConfig';
import { makeTranslator } from './translate';
import en from './locales/en.json';
import es from './locales/es.json';
import hi from './locales/hi.json';

const I18nContext = createContext(null);

function resolveMessages(locale) {
  const l = String(locale || 'en').toLowerCase();
  if (l.startsWith('es')) {
    return es;
  }
  if (l.startsWith('hi')) {
    return hi;
  }
  return en;
}

const RTL_PREFIXES = ['ar', 'he', 'fa', 'ur'];

function isRtlLocale(locale) {
  const l = String(locale || '').toLowerCase();
  return RTL_PREFIXES.some((p) => l === p || l.startsWith(`${p}-`));
}

export function I18nProvider({ children }) {
  const { data } = useApp();

  const locale = useMemo(() => {
    const stored = data?.settings?.language;
    if (stored) {
      return normalizeLanguageSelectValue(stored);
    }
    return resolveUserLocale(null);
  }, [data?.settings?.language]);

  const value = useMemo(() => {
    const messages = resolveMessages(locale);
    const t = makeTranslator(messages, en);
    return { t, locale };
  }, [locale]);

  useEffect(() => {
    document.documentElement.lang = value.locale || 'en';
    document.documentElement.dir = isRtlLocale(value.locale) ? 'rtl' : 'ltr';
  }, [value.locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider.');
  }
  return ctx;
}
