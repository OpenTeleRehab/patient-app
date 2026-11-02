import type { MigrationManifest } from 'redux-persist';

// Version of the persisted state (`persist:patient-app`). Users update over older versions with their data on
// the device (offline queues, unsynced patients), so a persisted slice's shape can't simply change:
// when it does, bump PERSIST_VERSION and add a step converting the previous version's state, e.g.
//   2: (state) => ({ ...state, activity: { ...state.activity, newField: [] } }),
// Steps run in order from the stored version up. Never edit or remove a step that has shipped.
export const PERSIST_VERSION = 3;

type Queues = Record<string, unknown>;
type PersistedV1 = {
  user?: { profile?: { id?: unknown } | null };
  activity?: Queues;
  screeningQuestionnaire?: Queues;
  patient?: Queues;
};
type PersistedV2 = {
  user?: { profile?: { id?: unknown } | null };
  survey?: { lastShownAt?: Record<string, unknown> };
};

const withOwner = (slice: Queues, queues: string[], ownerId: number | undefined) => {
  const result: Queues = { ...slice };

  queues.forEach((name) => {
    const queue = slice[name];

    if (Array.isArray(queue)) {
      result[name] = queue.map((item) =>
        item && typeof item === 'object' && (item as { owner_id?: unknown }).owner_id == null && ownerId != null
          ? { ...item, owner_id: ownerId }
          : item,
      );
    }
  });

  return result;
};

export const persistMigrations: MigrationManifest = {
  // 1: the first Expo release (data from the bare React Native app comes in through src/migration instead)
  // 2: queued work gets an owner (`owner_id`, see src/store/queue-owner.ts) and is only sent by them. What's queued
  // already is taken to be the saved profile's, the last account signed in. Queued supplementary withdrawals become
  // `{ transfer_id, owner_id }` (were transfer ids).
  2: (state) => {
    const persisted = state as (typeof state & PersistedV1) | undefined;

    if (!persisted) {
      return state;
    }

    const profileId = persisted.user?.profile?.id;
    const ownerId = typeof profileId === 'number' ? profileId : undefined;
    const removals = persisted.patient?.offlineRemovePendingSupplementary;

    // Only slices that were saved: a key set to undefined would replace the slice's state when merged
    const { activity, screeningQuestionnaire, patient } = persisted;

    return {
      ...persisted,
      ...(activity && {
        activity: withOwner(activity, ['offlineActivities', 'offlineQuestionnaireAnswers', 'offlineGoals'], ownerId),
      }),
      ...(screeningQuestionnaire && {
        screeningQuestionnaire: withOwner(screeningQuestionnaire, ['offlineInterviews'], ownerId),
      }),
      ...(patient && {
        patient: {
          ...patient,
          ...(Array.isArray(removals) && {
            offlineRemovePendingSupplementary: removals.map((item: unknown) =>
              typeof item === 'number' ? { transfer_id: item, ...(ownerId != null && { owner_id: ownerId }) } : item,
            ),
          }),
        },
      }),
    } as typeof state;
  },
  // 3: when each survey was last shown is kept per account (`survey.lastShownAt[profileId][surveyId]`, was by survey
  // id only), so one account seeing a survey doesn't hold it back from another on a shared phone. What's saved is
  // taken to be the saved profile's, as are the previous app's AsyncStorage keys (`legacyOwnerId`). Without a saved
  // profile nobody is registered, and the times are dropped.
  3: (state) => {
    const persisted = state as (typeof state & PersistedV2) | undefined;

    if (!persisted) {
      return state;
    }

    const profileId = persisted.user?.profile?.id;
    const ownerId = typeof profileId === 'number' ? profileId : undefined;
    const lastShownAt = persisted.survey?.lastShownAt ?? {};
    const hasTimes = Object.keys(lastShownAt).length > 0;

    return {
      ...persisted,
      survey: {
        ...persisted.survey,
        lastShownAt: ownerId != null && hasTimes ? { [ownerId]: lastShownAt } : {},
        legacyOwnerId: ownerId ?? null,
      },
    } as typeof state;
  },
};
