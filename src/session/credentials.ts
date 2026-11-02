import * as SecureStore from 'expo-secure-store';

// Kept in the Keychain / Keystore rather than in redux-persist. Never rename: updating users' saved PIN and password
// are stored under these keys.
const PIN_KEY = 'credentials.pin';
const PASSWORD_KEY = 'credentials.password';

export const getPin = () => SecureStore.getItemAsync(PIN_KEY);

export const savePin = (pin: string) => SecureStore.setItemAsync(PIN_KEY, pin);

export const getPassword = () => SecureStore.getItemAsync(PASSWORD_KEY);

export const savePassword = (password: string) => SecureStore.setItemAsync(PASSWORD_KEY, password);

export const clearCredentials = async () => {
  await Promise.all([SecureStore.deleteItemAsync(PIN_KEY), SecureStore.deleteItemAsync(PASSWORD_KEY)]);
};
