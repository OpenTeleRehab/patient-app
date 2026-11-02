import { getRandomValues } from 'expo-crypto';

// crypto-js needs `crypto.getRandomValues` for the random salt of each encryption, and looks for it once, when it's
// first imported. React Native has no Web Crypto, so this has to be imported before `crypto-js` in every file
// that uses it.
const globalCrypto = (globalThis as { crypto?: Partial<Crypto> }).crypto;

if (typeof globalCrypto?.getRandomValues !== 'function') {
  (globalThis as { crypto?: Partial<Crypto> }).crypto = {
    ...globalCrypto,
    getRandomValues: getRandomValues as Crypto['getRandomValues'],
  };
}
