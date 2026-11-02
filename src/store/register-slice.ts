import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { phoneApi } from '@/store/api/phone-api';
import type { UserType } from '@/store/session-slice';
import type { PhoneLookup } from '@/types/phone';

// The registration in progress (Register → Verify phone → Terms → Setup PIN). Not persisted: it holds the
// health worker's password and temporary token, and a restart begins the registration again.
type Registration = {
  registerAs: UserType;
  phone: string;
  dialCode: string;
  countryCode: string;
  email: string;
  password: string;
  // Health workers: the token from the email/password login that starts their registration
  tempAccessToken: string | null;
  // Patients: the SMS code, sent again with the new PIN
  otpCode: string | null;
};

type RegisterState = {
  registration: Registration | null;
  // Its requests go to this backend (`resolveBaseUrl`); the `phone` slice takes it only once the registration
  // completes, so an abandoned one leaves the registered account on its own server
  phoneLookup: PhoneLookup | null;
};

const initialState: RegisterState = {
  registration: null,
  phoneLookup: null,
};

export const registerSlice = createSlice({
  name: 'register',
  initialState,
  reducers: {
    registrationStarted(state, action: PayloadAction<Omit<Registration, 'otpCode'>>) {
      state.registration = { ...action.payload, otpCode: null };
      // Health workers register by email, without a lookup: drop one left from trying a phone number first
      if (action.payload.registerAs !== 'patient') {
        state.phoneLookup = null;
      }
    },
    phoneVerified(state, action: PayloadAction<string>) {
      if (state.registration) {
        state.registration.otpCode = action.payload;
      }
    },
    registrationCleared(state) {
      state.registration = null;
      state.phoneLookup = null;
    },
  },
  extraReducers: (builder) => {
    builder.addMatcher(phoneApi.endpoints.lookupPhone.matchFulfilled, (state, { payload }) => {
      state.phoneLookup = payload;
    });
  },
  selectors: {
    selectRegistration: (state) => state.registration,
    selectIsRegistering: (state) => !!state.registration,
    selectRegistrationPhoneLookup: (state) => state.phoneLookup,
  },
});

export const { registrationStarted, phoneVerified, registrationCleared } = registerSlice.actions;
export const { selectRegistration, selectIsRegistering, selectRegistrationPhoneLookup } = registerSlice.selectors;
