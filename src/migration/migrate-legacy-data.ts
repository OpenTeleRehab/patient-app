import AsyncStorage from '@react-native-async-storage/async-storage';

import { reportError } from '@/errors/report-error';
import { decodeLegacyPersistedState, LEGACY_LOCAL_KEYS, LEGACY_PERSIST_KEY } from '@/migration/legacy-data';
import { mapLegacyChat } from '@/migration/map-legacy-chat';
import { mapLegacyData } from '@/migration/map-legacy-data';
import { savePassword, savePin } from '@/session/credentials';
import type { AppDispatch, RootState } from '@/store';
import { type LegacyRestoredState, legacyStateRestored } from '@/store/legacy-restore';
import { legacyMigrationCompleted } from '@/store/migration-slice';

// Bump with each new step. 1: account, profile, credentials, offline queues and reference data. 2: chat rooms
// and offline messages. The old keys are kept, so a step added later can still read them.
export const LEGACY_MIGRATION_VERSION = 2;

const parseJson = <T>(value: string | null): T | null => {
  try {
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null;
  }
};

// The previous store app used the same package id and AsyncStorage database: an updating user stays registered and
// keeps unsynced offline work. If reading fails, nothing is marked done and the steps run again on the next launch.
export const migrateLegacyData = (fromVersion: number) => async (dispatch: AppDispatch, getState: () => RootState) => {
  try {
    const [[, raw], [, authInfo], [, languageId], [, treatmentPlanOutdated]] = await AsyncStorage.multiGet([
      LEGACY_PERSIST_KEY,
      LEGACY_LOCAL_KEYS.authInfo,
      LEGACY_LOCAL_KEYS.language,
      LEGACY_LOCAL_KEYS.treatmentPlanOutdated,
    ]);

    if (raw) {
      const decoded = decodeLegacyPersistedState(raw);

      // Unreadable for good: reported once, then the steps still run (with what the separate keys hold) and are
      // marked done, rather than failing on every launch
      if (!decoded) {
        reportError(new Error('Legacy persisted state is not readable JSON'), { source: 'legacy-migration' });
      }

      const state = decoded ?? {};
      let restored: LegacyRestoredState = {};

      if (fromVersion < 1) {
        const mapped = mapLegacyData({
          state,
          authInfo: parseJson(authInfo),
          languageId,
          isTreatmentPlanOutdated: treatmentPlanOutdated === 'true',
        });

        if (mapped.credentials.pin) {
          await savePin(mapped.credentials.pin);
        }

        if (mapped.credentials.password) {
          await savePassword(mapped.credentials.password);
        }

        restored = mapped.restored;
      }

      if (fromVersion < 2) {
        restored = { ...restored, ...mapLegacyChat(state, getState().chat) };
      }

      dispatch(legacyStateRestored(restored));
    }

    dispatch(legacyMigrationCompleted(LEGACY_MIGRATION_VERSION));
  } catch (error) {
    reportError(error, { source: 'legacy-migration' });
  }
};
