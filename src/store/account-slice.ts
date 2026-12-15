import { createAction, createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { UserType } from '@/store/session-slice';

// Persisted; holds no secrets: the PIN and password are in secure storage (`src/session/credentials.ts`)
type AccountState = {
  registerAs: UserType | null;
  phone: string | null;
  dialCode: string | null;
  // ISO code of the patient's country, sent as the `country` header at login
  countryCode: string | null;
  email: string | null;
};

type RegisteredAccount = AccountState & { registerAs: UserType };

const initialState: AccountState = {
  registerAs: null,
  phone: null,
  dialCode: null,
  countryCode: null,
  email: null,
};

// Another account was registered on this device, or this one was deleted (`accountDeleted` follows). The slices
// showing the previous account's own data (its plan, appointments, care team) drop it, so the new account never sees
// it while its own loads, or at all if that load fails. Offline queues are kept: they carry their owner and wait for
// them (queue-owner.ts).
export const accountSwitched = createAction('account/switched');

// The patient deleted their account from this device (the profile id it had). Unlike a switch, their offline work,
// chats, survey records and phone lookup go too: the account is gone, so none of it can ever be sent or shown, and
// a queued item would otherwise match a later account with the same id (ids repeat across countries).
export const accountDeleted = createAction<number | undefined>('account/deleted');

export const accountSlice = createSlice({
  name: 'account',
  initialState,
  reducers: {
    accountRegistered: (_state, action: PayloadAction<RegisteredAccount>) => action.payload,
  },
  extraReducers: (builder) => {
    builder.addCase(accountDeleted, () => initialState);
  },
  selectors: {
    selectAccount: (state) => state,
    // Once an account is registered here, the app opens on Login for good: an update or months without use must never
    // send the user back to Register as if the account were gone. (A saved `loginStartUntil` from earlier builds is
    // ignored.)
    selectAuthStartRoute: (state): 'login' | 'register' => (state.registerAs ? 'login' : 'register'),
  },
});

export const { accountRegistered } = accountSlice.actions;
export const { selectAccount, selectAuthStartRoute } = accountSlice.selectors;
