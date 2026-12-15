import * as Application from 'expo-application';
import { Platform } from 'react-native';

import { isApiError, isLoginRefusal, isRejectedByServer } from '@/errors/api-error-message';
import { reportError } from '@/errors/report-error';
import { getLegacyDeviceUid } from '@/modules/device-uid';
import { getSmsAppHash } from '@/modules/sms-retriever';
import { showAccountUnavailableWhenFree } from '@/session/account-unavailable';
import { clearCredentials, getPassword, getPin, savePassword, savePin } from '@/session/credentials';
import type { AppDispatch } from '@/store';
import { accountDeleted, accountRegistered, accountSwitched, selectAccount } from '@/store/account-slice';
import { api } from '@/store/api';
import type { ApiError } from '@/store/api/base-query';
import { countryApi } from '@/store/api/country-api';
import { phoneApi } from '@/store/api/phone-api';
import { userApi } from '@/store/api/user-api';
import { clearOutboxFiles } from '@/store/chat-thunks';
import { phoneLookupSaved } from '@/store/phone-slice';
import {
  phoneVerified,
  registrationCleared,
  registrationStarted,
  selectRegistration,
  selectRegistrationPhoneLookup,
} from '@/store/register-slice';
import {
  accessTokenRefreshed,
  selectHasAccessToken,
  selectPendingAccessToken,
  selectSession,
  type Session,
  signedIn,
  signedInOffline,
  signedOut,
  termsAcceptanceRequired,
  type UserType,
} from '@/store/session-slice';
import { createAppAsyncThunk, type RejectsWithApiError } from '@/store/thunk';
import { selectLanguageId } from '@/store/translation-slice';
import { profileChanged, profilePatched, selectProfile } from '@/store/user-slice';
import type { ChangePasswordPayload, Profile, ProfileUpdate } from '@/types/user';
import { NO_PATIENT_FOUND } from '@/utils/phone-number';

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// Undefined when none is published or they can't be loaded
const fetchLatestTermIds = async (dispatch: AppDispatch, languageId: number) => {
  const [terms, policy] = await Promise.all([
    dispatch(userApi.endpoints.getTermsOfService.initiate(languageId, { subscribe: false })),
    dispatch(userApi.endpoints.getPrivacyPolicy.initiate(languageId, { subscribe: false })),
  ]);

  return { termsId: terms.data?.id, policyId: policy.data?.id };
};

type StartRegistrationArgs =
  | { registerAs: 'patient'; phone: string; dialCode: string; countryCode: string; hash?: string; email?: string }
  | { registerAs: 'phc_worker'; email: string; password: string };

// Health workers' registration is a login that is completed by choosing a PIN
export const startRegistration = createAppAsyncThunk<void, StartRegistrationArgs, RejectsWithApiError>(
  'auth/startRegistration',
  async (args, { dispatch, rejectWithValue }) => {
    try {
      if (args.registerAs === 'phc_worker') {
        const { access_token } = await dispatch(
          userApi.endpoints.loginHealthWorker.initiate({ email: args.email, password: args.password }),
        ).unwrap();

        dispatch(
          registrationStarted({
            registerAs: 'phc_worker',
            email: args.email,
            password: args.password,
            tempAccessToken: access_token,
            phone: '',
            dialCode: '',
            countryCode: '',
          }),
        );
      } else {
        await dispatch(
          userApi.endpoints.sendRegisterCode.initiate({
            to: args.phone,
            hash: args.hash,
            // Also sends the code by email (the verify screen offers it after the resend delay)
            email: args.email || undefined,
            countryCode: args.countryCode,
          }),
        ).unwrap();

        dispatch(
          registrationStarted({
            registerAs: 'patient',
            phone: args.phone,
            dialCode: args.dialCode,
            countryCode: args.countryCode,
            email: args.email ?? '',
            password: '',
            tempAccessToken: null,
          }),
        );
      }
    } catch (error) {
      if (isApiError(error)) return rejectWithValue(error);
      throw error;
    }
  },
);

const patientNotFound: ApiError = { kind: 'rejected', status: 'REJECTED', message: NO_PATIENT_FOUND };

// The phone lookup is kept for this registration only (see `register-slice`). `phone` includes the dial code. On
// failure the lookup is dropped too, so nothing keeps using its backend.
export const startPatientRegistration = createAppAsyncThunk<
  void,
  { dialCode: string; phone: string },
  RejectsWithApiError
>('auth/startPatientRegistration', async ({ dialCode, phone }, { dispatch, rejectWithValue }) => {
  try {
    const lookup = await dispatch(phoneApi.endpoints.lookupPhone.initiate({ phone }))
      .unwrap()
      .catch((error: unknown) => {
        // Only this request's 404 means the number is unknown; the phone service answers it for no matching row
        throw isApiError(error) && error.kind === 'rejected' && error.status === 404 ? patientNotFound : error;
      });
    const country = await dispatch(
      countryApi.endpoints.getCountryByClinic.initiate(
        { clinic_id: lookup.clinic_id, service_type: lookup.service_type },
        { subscribe: false },
      ),
    ).unwrap();

    // The server answers success without a country when the clinic was removed or isn't linked to one
    if (!country) {
      reportError(new Error('No country for the clinic of a registering phone'), { screen: 'register' });
      throw patientNotFound;
    }

    await dispatch(
      startRegistration({
        registerAs: 'patient',
        phone,
        dialCode,
        countryCode: country.iso_code,
        hash: getSmsAppHash(),
      }),
    ).unwrap();
  } catch (error) {
    dispatch(registrationCleared());
    if (isApiError(error)) return rejectWithValue(error);
    throw error;
  }
});

export const verifyPhone = createAppAsyncThunk<void, string, RejectsWithApiError>(
  'auth/verifyPhone',
  async (code, { dispatch, getState, rejectWithValue }) => {
    const registration = selectRegistration(getState());

    if (!registration) {
      return rejectWithValue({ kind: 'rejected', status: 'REJECTED', message: 'No registration in progress' });
    }

    try {
      await dispatch(
        userApi.endpoints.verifyRegisterCode.initiate({
          to: registration.phone,
          code,
          email: registration.email || undefined,
          countryCode: registration.countryCode,
        }),
      ).unwrap();

      dispatch(phoneVerified(code));
    } catch (error) {
      if (isApiError(error)) return rejectWithValue(error);
      throw error;
    }
  },
);

// Saves the account but doesn't sign in yet: the screen confirms it first, then calls `finishRegistration` with the
// returned session. Clearing the registration earlier would send Set up PIN back to Register, and signing in would
// switch to the app under the success dialog. A registration left behind (the app closed meanwhile) is cleared by
// Login, which the registered account opens on.
export const completeRegistration = createAppAsyncThunk<Session, string, RejectsWithApiError>(
  'auth/completeRegistration',
  async (pin, { dispatch, getState, rejectWithValue }) => {
    const registration = selectRegistration(getState());
    const languageId = selectLanguageId(getState());
    // Read before the requests: a health worker's profile fetch already replaces the saved profile
    const previousIdentity = selectProfile(getState())?.identity;

    if (!registration) {
      return rejectWithValue({ kind: 'rejected', status: 'REJECTED', message: 'No registration in progress' });
    }

    let accessToken: string;
    let profile: Profile;

    try {
      if (registration.registerAs === 'phc_worker') {
        accessToken = registration.tempAccessToken ?? '';
        profile = await dispatch(
          userApi.endpoints.getHealthWorkerProfile.initiate(
            { accessToken, languageId },
            { subscribe: false, forceRefetch: true },
          ),
        ).unwrap();
      } else {
        const { termsId, policyId } = await fetchLatestTermIds(dispatch, languageId);

        ({ token: accessToken, profile } = await dispatch(
          userApi.endpoints.setupPin.initiate({
            pin,
            phone: registration.phone,
            otp_code: registration.otpCode ?? '',
            language: languageId,
            term_and_condition_id: termsId,
            privacy_and_policy_id: policyId,
            countryCode: registration.countryCode,
          }),
        ).unwrap());
      }
    } catch (error) {
      if (isApiError(error)) return rejectWithValue(error);
      throw error;
    }

    await savePin(pin);
    if (registration.registerAs === 'phc_worker') {
      await savePassword(registration.password);
    }

    dispatch(
      accountRegistered({
        registerAs: registration.registerAs,
        phone: registration.phone || null,
        dialCode: registration.dialCode || null,
        countryCode: registration.countryCode || null,
        email: registration.email || null,
      }),
    );

    // By identity, not id: each country's patient service numbers its patients from 1
    if (previousIdentity !== profile.identity) {
      dispatch(accountSwitched());
    }

    dispatch(profileChanged(profile));
    // The registered account's backend from now on
    const phoneLookup = selectRegistrationPhoneLookup(getState());

    if (phoneLookup) {
      dispatch(phoneLookupSaved(phoneLookup));
    }

    return { accessToken, userType: registration.registerAs };
  },
);

export const finishRegistration = (session: Session) => (dispatch: AppDispatch) => {
  dispatch(registrationCleared());
  dispatch(signedIn(session));
};

// `unreachable`: no verdict from the server, so the stored session may be used offline
type LoginOutcome = 'signedIn' | 'termsRequired' | 'rejected' | 'unreachable';

// Counts logouts. A login started before one (a background `relogin`) must not sign the user back in when its reply
// comes after it.
let sessionEpoch = 0;

// A patient who hasn't accepted the latest terms and privacy policy isn't signed in: the token waits in
// `session.pendingAccessToken` for `acceptLatestTerms`. With `epoch` (the `sessionEpoch` it started in), the result
// only changes the session if no logout came meanwhile.
const login = createAppAsyncThunk<LoginOutcome, { epoch?: number } | void>(
  'auth/login',
  async (options, { dispatch, getState }) => {
    const { registerAs, phone, email, countryCode } = selectAccount(getState());
    const epoch = options ? options.epoch : undefined;
    const isCurrent = () => epoch === undefined || epoch === sessionEpoch;

    try {
      if (registerAs === 'phc_worker') {
        const password = await getPassword();

        if (!email || !password) {
          return 'rejected';
        }

        const { access_token } = await dispatch(
          userApi.endpoints.loginHealthWorker.initiate({ email, password }),
        ).unwrap();

        if (!isCurrent()) {
          return 'signedIn';
        }

        dispatch(signedIn({ accessToken: access_token, userType: 'phc_worker' }));
        dispatch(
          userApi.endpoints.getHealthWorkerProfile.initiate(undefined, { subscribe: false, forceRefetch: true }),
        );

        return 'signedIn';
      }

      const pin = await getPin();

      if (registerAs !== 'patient' || !phone || !pin) {
        return 'rejected';
      }

      const { token, profile } = await dispatch(
        userApi.endpoints.loginPatient.initiate({ phone, pin, timezone: timezone(), countryCode }),
      ).unwrap();

      dispatch(profileChanged(profile));

      const { termsId, policyId } = await fetchLatestTermIds(dispatch, selectLanguageId(getState()));
      const acceptedTerms = !termsId || termsId === profile.term_and_condition_id;
      const acceptedPolicy = !policyId || policyId === profile.privacy_and_policy_id;

      if (!isCurrent()) {
        return 'signedIn';
      }

      if (!acceptedTerms || !acceptedPolicy) {
        dispatch(termsAcceptanceRequired(token));
        return 'termsRequired';
      }

      dispatch(signedIn({ accessToken: token, userType: 'patient' }));
      return 'signedIn';
    } catch (error) {
      // Only a refusal of these credentials signs the user out: a rate limit or a server fault says nothing about them
      if (isApiError(error)) {
        return isLoginRefusal(error) ? 'rejected' : 'unreachable';
      }

      throw error;
    }
  },
);

type PinLoginOutcome = LoginOutcome | 'offline' | 'wrongPin';

// When the server can't be reached the user is signed in offline on the persisted data, and `relogin` runs once
// online. `unreachable` only when there's no stored profile to work offline with.
export const signInWithPin = createAppAsyncThunk<PinLoginOutcome, string>(
  'auth/signInWithPin',
  async (pin, { dispatch, getState }) => {
    const storedPin = await getPin();

    if (!storedPin || pin !== storedPin) {
      return 'wrongPin';
    }

    const outcome = await dispatch(login()).unwrap();
    const { registerAs } = selectAccount(getState());

    if (outcome === 'unreachable' && registerAs && selectProfile(getState())) {
      dispatch(signedInOffline(registerAs));
      return 'offline';
    }

    return outcome;
  },
);

// The account, profile and credentials stay for the PIN login
export const logout = createAppAsyncThunk('auth/logout', async (_: void, { dispatch }) => {
  sessionEpoch += 1;
  dispatch(signedOut());
  dispatch(api.util.resetApiState());
});

// After an offline login, once online: refresh the session, and sign out only if the server rejects it. A logout
// while it runs wins: the reply then changes nothing.
export const relogin = createAppAsyncThunk<LoginOutcome>('auth/relogin', async (_, { dispatch }) => {
  const epoch = sessionEpoch;
  const outcome = await dispatch(login({ epoch })).unwrap();

  if (epoch !== sessionEpoch) {
    return outcome;
  }

  if (outcome === 'rejected') {
    await dispatch(logout());
    // Not awaited: requests waiting for this re-login would hang until the dialog is closed
    void showAccountUnavailableWhenFree();
  }

  return outcome;
});

export const acceptLatestTerms = createAppAsyncThunk<void, void, RejectsWithApiError>(
  'auth/acceptLatestTerms',
  async (_, { dispatch, getState, rejectWithValue }) => {
    const pendingAccessToken = selectPendingAccessToken(getState());

    if (!pendingAccessToken) {
      return rejectWithValue({ kind: 'rejected', status: 'REJECTED', message: 'No login waiting for the terms' });
    }

    const { termsId, policyId } = await fetchLatestTermIds(dispatch, selectLanguageId(getState()));
    let accessToken = pendingAccessToken;

    try {
      if (termsId) {
        const { token } = await dispatch(
          userApi.endpoints.acceptTermsOfService.initiate({ id: termsId, accessToken }),
        ).unwrap();

        accessToken = token || accessToken;
      }

      if (policyId) {
        const { token } = await dispatch(
          userApi.endpoints.acceptPrivacyPolicy.initiate({ id: policyId, accessToken }),
        ).unwrap();

        accessToken = token || accessToken;
      }
    } catch (error) {
      if (isApiError(error)) return rejectWithValue(error);
      throw error;
    }

    dispatch(profilePatched({ term_and_condition_id: termsId, privacy_and_policy_id: policyId }));
    dispatch(signedIn({ accessToken, userType: 'patient' }));
  },
);

export const deleteAccount = createAppAsyncThunk<void, void, RejectsWithApiError>(
  'auth/deleteAccount',
  async (_, { dispatch, getState, rejectWithValue }) => {
    try {
      await dispatch(userApi.endpoints.deleteProfile.initiate()).unwrap();
    } catch (error) {
      if (isApiError(error)) return rejectWithValue(error);
      throw error;
    }

    const profileId = selectProfile(getState())?.id;

    // In the same tick as the logout: the root layout picks Login or Register when the session ends, so the account
    // must already be gone then, or the app stays on a Login screen with nothing to sign in to
    dispatch(accountSwitched());
    dispatch(accountDeleted(profileId));
    await dispatch(logout());
    clearOutboxFiles();
    await clearCredentials();
  },
);

// Checks the PIN saved on the device; a patient without one (e.g. a failed migration) is checked by the server.
// Rejects when the server can't answer.
export const isCurrentPin = createAppAsyncThunk('auth/isCurrentPin', async (pin: string, { dispatch, getState }) => {
  const savedPin = await getPin();

  if (savedPin) {
    return savedPin === pin;
  }

  if (selectSession(getState())?.userType !== 'patient') {
    return false;
  }

  try {
    await dispatch(userApi.endpoints.comparePin.initiate(pin)).unwrap();
    return true;
  } catch (error) {
    if (isRejectedByServer(error)) {
      return false;
    }

    throw error;
  }
});

// Patients change the PIN on the server (which issues a new token); health workers' PIN is only on the device
export const changePin = createAppAsyncThunk<void, string, RejectsWithApiError>(
  'auth/changePin',
  async (pin, { dispatch, getState, rejectWithValue }) => {
    if (selectSession(getState())?.userType === 'patient') {
      try {
        const { token } = await dispatch(userApi.endpoints.changePin.initiate(pin)).unwrap();

        dispatch(accessTokenRefreshed(token));
      } catch (error) {
        if (isApiError(error)) return rejectWithValue(error);
        throw error;
      }
    }

    await savePin(pin);
  },
);

// The new password is stored for the next login
export const changePassword = createAppAsyncThunk<void, ChangePasswordPayload, RejectsWithApiError>(
  'auth/changePassword',
  async (payload, { dispatch, rejectWithValue }) => {
    try {
      await dispatch(userApi.endpoints.changePassword.initiate(payload)).unwrap();
    } catch (error) {
      if (isApiError(error)) return rejectWithValue(error);
      throw error;
    }

    await savePassword(payload.new_password);
  },
);

export const updateProfile = createAppAsyncThunk<void, ProfileUpdate, RejectsWithApiError>(
  'auth/updateProfile',
  async (changes, { dispatch, getState, rejectWithValue }) => {
    const state = getState();
    const profile = selectProfile(state);
    const userType: UserType | undefined = selectSession(state)?.userType;

    try {
      if (userType === 'phc_worker') {
        await dispatch(userApi.endpoints.updateHealthWorkerProfile.initiate(changes)).unwrap();
      } else if (profile) {
        await dispatch(userApi.endpoints.updatePatientProfile.initiate({ ...changes, id: profile.id })).unwrap();
      }
    } catch (error) {
      if (isApiError(error)) return rejectWithValue(error);
      throw error;
    }
  },
);

// Needs a real session token; failures are ignored, the next session sends it again
export const registerFirebaseToken = createAppAsyncThunk(
  'auth/registerFirebaseToken',
  async ({ firebaseToken, voipToken }: { firebaseToken: string; voipToken?: string }, { dispatch, getState }) => {
    if (!selectHasAccessToken(getState())) {
      return;
    }

    // Must stay the id existing installs sent (react-native-device-info `getUniqueId()`), so the server keeps one
    // record per device after the update: ANDROID_ID on Android; on iOS the id kept in the Keychain, falling back to
    // the vendor id where the native module isn't available (Expo Go)
    const deviceId =
      Platform.OS === 'android'
        ? Application.getAndroidId()
        : (getLegacyDeviceUid() ?? (await Application.getIosIdForVendorAsync()));

    await dispatch(
      userApi.endpoints.createFirebaseToken.initiate({
        firebase_token: firebaseToken,
        device_id: deviceId ?? '',
        ...(voipToken && { voip_token: voipToken }),
      }),
    );
  },
);
