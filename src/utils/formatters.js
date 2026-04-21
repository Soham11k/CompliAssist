export function formatDisplayDate(dateValue, options = {}) {
  if (!dateValue) {
    return 'Not scheduled';
  }

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return dateValue;
  }

  const { locale, timeZone } = options;
  const formatOptions = {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  };

  if (timeZone) {
    formatOptions.timeZone = timeZone;
  }

  return new Intl.DateTimeFormat(locale || undefined, formatOptions).format(date);
}

export function formatBytes(bytes, options = {}) {
  if (!bytes) {
    return '0 B';
  }

  const { locale } = options;
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const numberFormatter = new Intl.NumberFormat(locale || undefined, {
    maximumFractionDigits: unitIndex === 0 ? 0 : 1,
    minimumFractionDigits: 0,
  });

  const rounded =
    value >= 10 || unitIndex === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  const display = numberFormatter.format(rounded);

  return `${display} ${units[unitIndex]}`;
}

export function formatInteger(value, options = {}) {
  const { locale } = options;
  return new Intl.NumberFormat(locale || undefined, {
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export function formatCurrencyMajor(value, options = {}) {
  const { locale, currency = 'USD' } = options;
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return '';
  }
  return new Intl.NumberFormat(locale || undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
}

export function getInitials(value) {
  return String(value || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}
