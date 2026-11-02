import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type UserType = 'patient' | 'phc_worker';

export type Session = {
  // Empty for an offline session (signed in with the stored PIN while the server was unreachable)
  accessToken: string;
  userType: UserType;
};

// Not persisted: the access token is never written to disk, so a cold start needs a login
type SessionState = {
  session: Session | null;
  // Signed in offline: the app works on persisted data until a re-login succeeds (`relogin`)
  isOffline: boolean;
  // A patient login whose token is withheld until the latest terms and privacy policy are accepted
  pendingAccessToken: string | null;
};

const initialState: SessionState = {
  session: null,
  isOffline: false,
  pendingAccessToken: null,
};

export const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    signedIn(state, action: PayloadAction<Session>) {
      state.session = action.payload;
      state.isOffline = false;
      state.pendingAccessToken = null;
    },
    signedInOffline(state, action: PayloadAction<UserType>) {
      state.session = { accessToken: '', userType: action.payload };
      state.isOffline = true;
      state.pendingAccessToken = null;
    },
    accessTokenRefreshed(state, action: PayloadAction<string>) {
      if (state.session) {
        state.session.accessToken = action.payload;
      }
    },
    termsAcceptanceRequired(state, action: PayloadAction<string>) {
      state.session = null;
      state.isOffline = false;
      state.pendingAccessToken = action.payload;
    },
    signedOut() {
      return initialState;
    },
  },
  selectors: {
    selectSession: (state) => state.session,
    selectIsPatient: (state) => state.session?.userType === 'patient',
    selectIsHealthWorker: (state) => state.session?.userType === 'phc_worker',
    selectIsOfflineSession: (state) => state.isOffline,
    // A real server token: required for network syncs (combine with the device being online, see `useCanSync`)
    selectHasAccessToken: (state) => !!state.session?.accessToken && !state.isOffline,
    selectPendingAccessToken: (state) => state.pendingAccessToken,
    selectIsTermsAcceptanceRequired: (state) => !!state.pendingAccessToken,
  },
});

export const { signedIn, signedInOffline, accessTokenRefreshed, termsAcceptanceRequired, signedOut } =
  sessionSlice.actions;
export const {
  selectSession,
  selectIsPatient,
  selectIsHealthWorker,
  selectIsOfflineSession,
  selectHasAccessToken,
  selectPendingAccessToken,
  selectIsTermsAcceptanceRequired,
} = sessionSlice.selectors;
