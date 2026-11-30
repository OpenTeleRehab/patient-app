import { pad } from '@/utils/pad';

// DDMMYYHHmmss
export const downloadTimestamp = (now = new Date()) =>
  `${pad(now.getDate())}${pad(now.getMonth() + 1)}${String(now.getFullYear()).slice(2)}` +
  `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-');

// A name taken from a URL path. One with a bare "%" ("100%.jpg") isn't valid encoding and is kept as it is.
export const decodeFileName = (name: string) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};
