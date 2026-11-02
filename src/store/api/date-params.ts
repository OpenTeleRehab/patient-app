import { pad } from '@/utils/pad';

// `DD/MM/YYYY` in local time: the backend's `date_format`, e.g. the treatment plan's `today`
export const formatLocalDate = (date: Date = new Date()) =>
  `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;

// `YYYY-MM-DD` in local time: the format of a treatment plan activity's `date`
export const formatLocalIsoDate = (date: Date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const formatUtcDate = (date: Date = new Date()) =>
  `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;

// `YYYY-MM-DD HH:mm:ss` in UTC: how appointment dates are sent and compared (`now`, `start_date`, filters)
export const formatUtcDateTime = (date: Date = new Date()) =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
  `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
