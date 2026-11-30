import '@/polyfills/crypto';
import CryptoJS from 'crypto-js';
import { createTransform } from 'redux-persist';

import { reportError } from '@/errors/report-error';

// Must stay the passphrase existing installs encrypted with. It's in the source, so this only hides the data from
// casual reading; a key that can't be lost means offline work never becomes unreadable. Changing it makes
// everything saved unreadable: don't.
const PASSPHRASE = 'OrgHiOpenRehabSecret';

export const encryptSlice = (state: unknown) => CryptoJS.AES.encrypt(JSON.stringify(state), PASSPHRASE).toString();

export const decryptSlice = (saved: unknown, key: string | number | symbol) => {
  // Saved before encryption was added (earlier builds of this app): used as is, encrypted on the next write
  if (typeof saved !== 'string') {
    return saved;
  }

  try {
    const json = CryptoJS.AES.decrypt(saved, PASSPHRASE).toString(CryptoJS.enc.Utf8);

    return JSON.parse(json);
  } catch (error) {
    // Corrupted: start this slice empty (its initial state) rather than failing the whole restore
    reportError(error, { source: 'persist', slice: String(key) });
    return {};
  }
};

// The chat has its own transform (`chat-persist.ts`: same encryption, capped and throttled)
export const encryptTransform = createTransform<unknown, unknown>(encryptSlice, decryptSlice, { blacklist: ['chat'] });
