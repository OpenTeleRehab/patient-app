import '@/polyfills/crypto';
import CryptoJS from 'crypto-js';

// Left in AsyncStorage by the bare React Native store builds (1.12.x / iOS 1.36.x); users' data is migrated from it

// redux-persist v6 root key (`persist:` + persist config key)
export const LEGACY_PERSIST_KEY = 'persist:OrgHiOpenRehab';
// The old `storeLocalData` helper's key prefix
const LEGACY_LOCAL_PREFIX = '@OrgHiPatientApp:';

export const LEGACY_LOCAL_KEYS = {
  authInfo: `${LEGACY_LOCAL_PREFIX}AuthInfo`,
  language: `${LEGACY_LOCAL_PREFIX}Language`,
  treatmentPlanOutdated: `${LEGACY_LOCAL_PREFIX}TreatmentPlanOutdated`,
};
// Each persisted slice was AES-encrypted (CryptoJS passphrase mode) with this fixed key
const LEGACY_PASSPHRASE = 'OrgHiOpenRehabSecret';

// The old slices, decrypted; only the fields the migration reads are typed, loosely, as the data is untrusted
export type LegacyState = {
  user?: {
    profile?: Record<string, unknown>;
    phone?: string;
    email?: string;
    password?: string;
    pin?: string;
    dial_code?: string;
    countryCode?: string;
    registerAs?: string;
  };
  phone?: {
    apiBaseURL?: string;
    adminApiBaseURL?: string;
    therapistApiBaseURL?: string;
    chatBaseURL?: string;
    chatWebsocketURL?: string;
    phoneNumber?: string | null;
    clinicId?: number | null;
    organization?: string | null;
  };
  translation?: { language?: number | string; messages?: Record<string, string> };
  appSettings?: { skipVersion?: number | null };
  activity?: {
    treatmentPlan?: Record<string, unknown>;
    offlineActivities?: unknown[];
    offlineQuestionnaireAnswers?: unknown[];
    offlineGoals?: unknown[];
  };
  patient?: { patientsForPhcWorker?: unknown[]; offlineRemovePendingSupplementary?: unknown[] };
  screeningQuestionnaire?: {
    screeningQuestionnaireList?: unknown[];
    screeningQuestionnaireHistoryByUser?: Record<string, unknown[]>;
    offlineInterviews?: unknown[];
  };
  province?: { provinces?: unknown[]; provincesByUserCountry?: unknown };
  clinic?: { clinic?: unknown; clinicList?: unknown[] };
  appointment?: { appointments?: unknown[] };
  // Read by `mapLegacyChat`, which types it itself
  rocketchat?: Record<string, unknown>;
  [slice: string]: Record<string, unknown> | undefined;
};

export type LegacyData = {
  state: LegacyState;
  // AUTH_INFO: `{ phone, timespan: 'DD/MM/YYYY', country }`, set at registration
  authInfo: { phone?: string; timespan?: string; country?: string } | null;
  languageId: string | null;
  isTreatmentPlanOutdated: boolean;
};

// redux-persist v6 stored `JSON.stringify({ slice: JSON.stringify(transformed) })`; the transform output is the
// CryptoJS ciphertext of the slice JSON. A slice that can't be decrypted is skipped rather than failing the rest.
// `null` when the root itself isn't readable JSON: that won't change on a later launch, so it isn't worth retrying.
export function decodeLegacyPersistedState(raw: string): LegacyState | null {
  let outer: Record<string, string>;

  try {
    outer = JSON.parse(raw) as Record<string, string>;
  } catch {
    return null;
  }

  if (!outer || typeof outer !== 'object' || Array.isArray(outer)) {
    return null;
  }

  const state: LegacyState = {};

  Object.entries(outer).forEach(([slice, serialized]) => {
    if (slice === '_persist') {
      return;
    }

    try {
      const ciphertext = JSON.parse(serialized) as string;
      const json = CryptoJS.AES.decrypt(ciphertext, LEGACY_PASSPHRASE).toString(CryptoJS.enc.Utf8);

      state[slice] = JSON.parse(json);
    } catch {
      // Corrupt or unreadable: that slice starts empty
    }
  });

  return state;
}
