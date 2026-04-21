import { useMemo } from 'react';
import { getComplianceRegion } from '../../shared/complianceRegion.js';
import { useApp } from '../context/AppContext';
import {
  formatBytes as formatBytesInner,
  formatCurrencyMajor as formatCurrencyMajorInner,
  formatDisplayDate as formatDisplayDateInner,
  formatInteger as formatIntegerInner,
} from '../utils/formatters';
import { normalizeTimeZoneId, resolveUserLocale } from '../utils/localeConfig';

export function useAppFormatting() {
  const { data } = useApp();
  const settings = data?.settings;

  const locale = useMemo(() => resolveUserLocale(settings?.language), [settings?.language]);
  const timeZone = useMemo(() => normalizeTimeZoneId(settings?.timezone), [settings?.timezone]);
  const currency = useMemo(
    () => getComplianceRegion(settings?.complianceRegion).currency,
    [settings?.complianceRegion],
  );

  const formatDisplayDate = useMemo(
    () => (dateValue) => formatDisplayDateInner(dateValue, { locale, timeZone }),
    [locale, timeZone],
  );

  const formatBytes = useMemo(
    () => (byteValue) => formatBytesInner(byteValue, { locale }),
    [locale],
  );

  const formatInteger = useMemo(
    () => (value) => formatIntegerInner(value, { locale }),
    [locale],
  );

  const formatCurrencyMajor = useMemo(
    () => (value) => formatCurrencyMajorInner(value, { locale, currency }),
    [locale, currency],
  );

  return { formatDisplayDate, formatBytes, formatInteger, formatCurrencyMajor, locale, timeZone, currency };
}
