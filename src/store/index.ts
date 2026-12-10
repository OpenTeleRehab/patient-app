import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { combineSlices, configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query/react';
import { AppState } from 'react-native';
import { createLogger } from 'redux-logger';
import {
  createMigrate,
  FLUSH,
  PAUSE,
  PERSIST,
  persistReducer,
  persistStore,
  PURGE,
  REGISTER,
  REHYDRATE,
} from 'redux-persist';
import autoMergeLevel2 from 'redux-persist/lib/stateReconciler/autoMergeLevel2';

import { setTranslations } from '@/i18n';
import { accountSlice } from '@/store/account-slice';
import { achievementSlice } from '@/store/achievement-slice';
import { activitySlice } from '@/store/activity-slice';
import { api } from '@/store/api';
import { appUpdateSlice } from '@/store/app-update-slice';
import { appointmentSlice } from '@/store/appointment-slice';
import { assistiveTechnologySlice } from '@/store/assistive-technology-slice';
import { callSlice } from '@/store/call-slice';
import { chatConnectionSlice } from '@/store/chat-connection-slice';
import { chatPersistTransform, setChatSaveRequester } from '@/store/chat-persist';
import { chatSaveRequested, chatSlice } from '@/store/chat-slice';
import { clinicSlice } from '@/store/clinic-slice';
import { countrySlice } from '@/store/country-slice';
import { encryptTransform } from '@/store/encrypt-transform';
import { indicatorSlice } from '@/store/indicator-slice';
import { languageSlice } from '@/store/language-slice';
import { legacyStateRestored } from '@/store/legacy-restore';
import { loadingSlice } from '@/store/loading-slice';
import { migrationSlice } from '@/store/migration-slice';
import { patientSlice } from '@/store/patient-slice';
import { PERSIST_VERSION, persistMigrations } from '@/store/persist-migrations';
import { phcAppointmentSlice } from '@/store/phc-appointment-slice';
import { phcServiceSlice } from '@/store/phc-service-slice';
import { phcUpcomingSlice } from '@/store/phc-upcoming-slice';
import { phoneSlice } from '@/store/phone-slice';
import { professionSlice } from '@/store/profession-slice';
import { provinceSlice } from '@/store/province-slice';
import { regionSlice } from '@/store/region-slice';
import { registerSlice } from '@/store/register-slice';
import { screeningQuestionnaireSlice } from '@/store/screening-questionnaire-slice';
import { sessionSlice } from '@/store/session-slice';
import { staticPageSlice } from '@/store/static-page-slice';
import { surveySlice } from '@/store/survey-slice';
import { therapistSlice } from '@/store/therapist-slice';
import { transferSlice } from '@/store/transfer-slice';
import { selectMessages, translationSlice } from '@/store/translation-slice';
import { userSlice } from '@/store/user-slice';

const rootReducer = combineSlices(
  sessionSlice,
  userSlice,
  phoneSlice,
  countrySlice,
  translationSlice,
  appUpdateSlice,
  loadingSlice,
  migrationSlice,
  accountSlice,
  languageSlice,
  staticPageSlice,
  achievementSlice,
  registerSlice,
  patientSlice,
  transferSlice,
  screeningQuestionnaireSlice,
  phcServiceSlice,
  regionSlice,
  provinceSlice,
  professionSlice,
  clinicSlice,
  therapistSlice,
  assistiveTechnologySlice,
  activitySlice,
  appointmentSlice,
  phcAppointmentSlice,
  phcUpcomingSlice,
  indicatorSlice,
  chatSlice,
  chatConnectionSlice,
  callSlice,
  surveySlice,
  api,
);

// Migrated legacy data is merged into each slice in one step (see src/migration)
const appReducer = ((state, action) => {
  if (state && legacyStateRestored.match(action)) {
    const merged: Record<string, unknown> = { ...state };

    Object.entries(action.payload).forEach(([slice, fields]) => {
      merged[slice] = { ...(state as Record<string, object>)[slice], ...fields };
    });

    return rootReducer(merged as typeof state, action);
  }

  return rootReducer(state, action);
}) as typeof rootReducer;

const persistedReducer = persistReducer<ReturnType<typeof rootReducer>>(
  {
    // Never rename: the key is where updating users' data lives
    key: 'patient-app',
    version: PERSIST_VERSION,
    migrate: createMigrate(persistMigrations, { debug: __DEV__ }),
    // Merge saved fields into each slice's initial state, so a field added in an update starts at its default
    // instead of undefined (the default level 1 would replace the whole slice with the saved one)
    stateReconciler: autoMergeLevel2,
    storage: AsyncStorage,
    // Slices saved unencrypted by earlier builds are still read. The chat has its own transform, capped per room
    // and throttled (chat-persist.ts).
    transforms: [encryptTransform, chatPersistTransform],
    blacklist: [
      // The access token is never written to disk: a cold start needs a login
      sessionSlice.reducerPath,
      // RTK Query's cache isn't persisted; data needed offline is copied into persisted slices instead
      api.reducerPath,
      // A count saved mid-request would leave the app stuck under the overlay after a restart
      loadingSlice.reducerPath,
      // The registration in progress holds the health worker's password and temporary token
      registerSlice.reducerPath,
      // Filters and tab badges are per session
      phcAppointmentSlice.reducerPath,
      indicatorSlice.reducerPath,
      // The chat login token stays in memory; connection flags are per session
      chatConnectionSlice.reducerPath,
      // A call doesn't outlive the app
      callSlice.reducerPath,
    ],
  },
  appReducer,
);

// Development builds with EXPO_PUBLIC_REDUX_LOGGER=1 in .env.local: every action with the state before and after, in
// React Native DevTools' console. Off by default (it logs the whole state on each action) and never in a release
// build. RTK Query's own actions are left out unless it's `all`.
const reduxLoggerMode = __DEV__ ? process.env.EXPO_PUBLIC_REDUX_LOGGER : undefined;
const reduxLogger = () =>
  createLogger({
    collapsed: true,
    duration: true,
    predicate: (_getState, action: { type?: string }) =>
      reduxLoggerMode === 'all' || !action.type?.startsWith(`${api.reducerPath}/`),
  });

// Both development-only checks walk the whole state after every action, and rehydrated slices aren't frozen, so the
// serializable check can't skip what it has already seen. The treatment plan alone (every day of the plan, about
// 37,000 values) made them take 50 and 300 ms; the query cache, translations and chat histories add to it. These
// only change through Immer reducers and only hold parsed JSON.
const LARGE_STATE_PATHS = [api.reducerPath, 'activity.treatmentPlan', 'translation.messages', 'chat.rooms'];

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) => {
    const middleware = getDefaultMiddleware({
      immutableCheck: {
        ignoredPaths: LARGE_STATE_PATHS,
      },
      serializableCheck: {
        // redux-persist's own actions carry functions
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        ignoredPaths: LARGE_STATE_PATHS,
      },
    }).concat(api.middleware);

    return reduxLoggerMode === '1' || reduxLoggerMode === 'all' ? middleware.concat(reduxLogger()) : middleware;
  },
});

export const persistor = persistStore(store);
setChatSaveRequester(() => store.dispatch(chatSaveRequested()));

let appliedMessages: Record<string, string> | undefined;

// Keep this synchronous: notification texts are translated in effects that run on the new messages (the reminders),
// and those must find them already in i18next
store.subscribe(() => {
  const messages = selectMessages(store.getState());

  if (messages !== appliedMessages) {
    appliedMessages = messages;
    setTranslations(messages);
  }
});

// React Native has no window focus/online events: the app coming to the foreground counts as focus
// (`refetchOnFocus`) and NetInfo drives online/offline (`refetchOnReconnect`)
setupListeners(store.dispatch, (dispatch, { onFocus, onFocusLost, onOnline, onOffline }) => {
  const appStateSubscription = AppState.addEventListener('change', (state) => {
    dispatch(state === 'active' ? onFocus() : onFocusLost());
  });

  let isOnline: boolean | undefined;
  const unsubscribeNetInfo = NetInfo.addEventListener((state) => {
    // Reachability is unknown (null) for a moment after a change; only a definite "unreachable" counts as offline
    const online = !!state.isConnected && state.isInternetReachable !== false;

    // NetInfo repeats events for the same state; act on real changes only, so a reconnect refetches once
    if (online !== isOnline) {
      isOnline = online;
      dispatch(online ? onOnline() : onOffline());
    }
  });

  return () => {
    appStateSubscription.remove();
    unsubscribeNetInfo();
  };
});

export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = typeof store.dispatch;
export type AppStore = typeof store;
