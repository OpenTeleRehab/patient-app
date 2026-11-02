import i18n from '@/i18n';
import { pad } from '@/utils/pad';

export const formatDate = (date: Date) => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;

// "10 Nov 2026": always day, month, year, with the month in `locale` (the locale's own medium format puts the month first in English)
export const formatDayMonthYear = (date: Date, locale?: string) =>
  `${date.getDate()} ${date.toLocaleDateString(locale, { month: 'short' })} ${date.getFullYear()}`;

// Local 24 h `HH:mm`, the value the time fields hold
export const formatTime = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

// 12 h clock time for display ("09:30 AM"), as the old app's `hh:mm A`. Built by hand: Hermes's `toLocaleTimeString`
// doesn't reliably honour `hour12`, and the appointment time fields showed no AM / PM
export const formatClockTime = (date: Date) => {
  const hours = date.getHours();

  return `${pad(hours % 12 || 12)}:${pad(date.getMinutes())} ${hours < 12 ? 'AM' : 'PM'}`;
};

// The API sometimes returns ISO dates ("1990-05-21T00:00:00.000000Z"); they're read as calendar days, not shifted
// by the time zone
export function parseDate(value?: string | null): Date | undefined {
  if (!value) {
    return undefined;
  }

  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  const [day, month, year] = dmy
    ? [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])]
    : iso
      ? [Number(iso[3]), Number(iso[2]), Number(iso[1])]
      : [NaN, NaN, NaN];

  const date = new Date(year, month - 1, day);

  // Rejects 31/02/2000 and the like, which Date would roll over into the next month
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

export function formatAge(birthDate: Date | undefined, today = new Date()): string | undefined {
  if (!birthDate || birthDate > today) {
    return undefined;
  }

  let years = today.getFullYear() - birthDate.getFullYear();
  let months = today.getMonth() - birthDate.getMonth();
  let days = today.getDate() - birthDate.getDate();

  if (days < 0) {
    months -= 1;
    days += new Date(today.getFullYear(), today.getMonth(), 0).getDate();
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  if (years > 0) {
    return `${years} ${i18n.t(years === 1 ? 'age.single_year' : 'age.plural_year')}`;
  }

  if (months > 0) {
    return `${months} ${i18n.t(months === 1 ? 'age.single_month' : 'age.plural_month')}`;
  }

  return `${days} ${i18n.t(days === 1 ? 'age.single_day' : 'age.plural_day')}`;
}

// Backends send UTC as `YYYY-MM-DD HH:mm:ss` (appointment columns) or ISO 8601 (Laravel's JSON dates).
// Fractional seconds are dropped: Hermes rejects six digits.
export const fromUtc = (value: string) => {
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.exec(value.trim());

  if (!match) {
    return new Date(value);
  }

  const [, day, time, zone] = match;

  return new Date(`${day}T${time.length === 5 ? `${time}:00` : time}${zone && zone !== 'Z' ? zone : 'Z'}`);
};
