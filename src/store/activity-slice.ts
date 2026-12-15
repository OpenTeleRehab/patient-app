import NetInfo from '@react-native-community/netinfo';
import { createSelector, createSlice, original, type PayloadAction } from '@reduxjs/toolkit';
import { AccessibilityInfo } from 'react-native';

import { getApiErrorMessage, isKeptForRetry } from '@/errors/api-error-message';
import i18n from '@/i18n';
import type { AppDispatch, RootState } from '@/store';
import { accountDeleted, accountSwitched } from '@/store/account-slice';
import { activityApi } from '@/store/api/activity-api';
import type { ApiError } from '@/store/api/base-query';
import { loadingFinished, loadingStarted } from '@/store/loading-slice';
import { isOwnWork, selectQueueOwnerId, withoutOwner } from '@/store/queue-owner';
import { createAppAsyncThunk } from '@/store/thunk';
import { selectLanguageId } from '@/store/translation-slice';
import { sendQueue } from '@/sync/queue-policy';
import { toast } from '@/toast';
import type {
  ActivityCompletion,
  GoalCompletion,
  OfflineActivityCompletion,
  OfflineGoalCompletion,
  OfflineQuestionnaireCompletion,
  QuestionnaireCompletion,
  SubmittedAnswer,
  TreatmentPlan,
} from '@/types/activity';

// Persisted: the treatment plan is shown offline, and completions made offline are queued here until they're sent
type ActivityState = {
  // Last plan fetched (`getTreatmentPlan`); screens read this and subscribe to the query to refresh it
  treatmentPlan: TreatmentPlan | null;
  // A push said the therapist changed the plan; stays set until a fetch starts (the push may arrive while the app
  // is killed or offline, so it's persisted)
  isTreatmentPlanOutdated: boolean;
  offlineActivities: OfflineActivityCompletion[];
  offlineQuestionnaireAnswers: OfflineQuestionnaireCompletion[];
  offlineGoals: OfflineGoalCompletion[];
};

const initialState: ActivityState = {
  treatmentPlan: null,
  isTreatmentPlanOutdated: false,
  offlineActivities: [],
  offlineQuestionnaireAnswers: [],
  offlineGoals: [],
};

// Drop only what was sent (by identity): items queued while the request ran stay for the next sync
const withoutSent = <T>(queue: T[] | undefined, sent: T[]) => (queue ?? []).filter((item) => !sent.includes(item));

const isActivityCompleted = (
  activity: TreatmentPlan['activities'][number],
  state: Pick<ActivityState, 'offlineActivities' | 'offlineQuestionnaireAnswers' | 'offlineGoals'>,
) => {
  if (activity.completed) {
    return true;
  }

  if (activity.type === 'goal') {
    return state.offlineGoals.some(
      (goal) => goal.activity_id === activity.activity_id && goal.day === activity.day && goal.week === activity.week,
    );
  }

  const queue = activity.type === 'questionnaire' ? state.offlineQuestionnaireAnswers : state.offlineActivities;

  return queue.some((item) => item.id === activity.id);
};

// Counts completions still queued offline. `today` (`formatLocalIsoDate()`) is passed in so the count follows the
// date.
const selectTodaySummary = createSelector(
  [(state: ActivityState) => state, (_state: ActivityState, today: string) => today],
  (state, today) => {
    const activities = state.treatmentPlan?.activities.filter((activity) => activity.date === today) ?? [];
    const completed = activities.filter((activity) => isActivityCompleted(activity, state)).length;

    return { all: activities.length, completed };
  },
);

export const activitySlice = createSlice({
  name: 'activity',
  initialState,
  reducers: {
    treatmentPlanMarkedOutdated(state) {
      state.isTreatmentPlanOutdated = true;
    },
    // One queued completion per activity (and goal day): a second one is a repeated tap, not new work
    activityQueued(state, action: PayloadAction<OfflineActivityCompletion>) {
      if (!state.offlineActivities.some((item) => item.id === action.payload.id)) {
        state.offlineActivities.push(action.payload);
      }
    },
    questionnaireAnswerQueued(state, action: PayloadAction<OfflineQuestionnaireCompletion>) {
      if (!state.offlineQuestionnaireAnswers.some((item) => item.id === action.payload.id)) {
        state.offlineQuestionnaireAnswers.push(action.payload);
      }
    },
    goalQueued(state, action: PayloadAction<GoalCompletion & { owner_id?: number }>) {
      const { goal_id, week, day } = action.payload;

      if (!state.offlineGoals.some((item) => item.goal_id === goal_id && item.week === week && item.day === day)) {
        state.offlineGoals.push({ ...action.payload, activity_id: goal_id });
      }
    },
    // The server has these completions (sent from the queue, or straight away online). They're marked done in the
    // saved plan with what was submitted, so the cards and results stay right until the plan reloads, and leave the
    // queue at once: a sync cut short (the app killed during the reload) doesn't send them again. Queued items are
    // compared by identity against the stored (non-draft) ones.
    activitiesSent(state, action: PayloadAction<OfflineActivityCompletion[]>) {
      action.payload.forEach((item) => {
        const activity = state.treatmentPlan?.activities.find((entry) => entry.id === item.id);

        if (activity) {
          Object.assign(activity, {
            completed: true,
            pain_level: item.pain_level ?? null,
            completed_sets: item.sets ?? null,
            completed_reps: item.reps ?? null,
          });
        }
      });

      state.offlineActivities = withoutSent(original(state.offlineActivities), action.payload);
    },
    questionnaireAnswersSent(state, action: PayloadAction<OfflineQuestionnaireCompletion[]>) {
      action.payload.forEach((item) => {
        const activity = state.treatmentPlan?.activities.find((entry) => entry.id === item.id);

        if (activity) {
          activity.completed = true;
          activity.answers = Object.entries(item.answers).map(([questionId, answer]): SubmittedAnswer => ({
            question_id: Number(questionId),
            answer,
          }));
        }
      });

      state.offlineQuestionnaireAnswers = withoutSent(original(state.offlineQuestionnaireAnswers), action.payload);
    },
    goalsSent(state, action: PayloadAction<(GoalCompletion & { owner_id?: number })[]>) {
      action.payload.forEach((item) => {
        const goal = state.treatmentPlan?.activities.find(
          (entry) =>
            entry.type === 'goal' &&
            entry.activity_id === item.goal_id &&
            entry.week === item.week &&
            entry.day === item.day,
        );

        if (goal) {
          goal.completed = true;
          goal.satisfaction = item.satisfaction;
        }
      });

      state.offlineGoals = withoutSent(original(state.offlineGoals), action.payload as OfflineGoalCompletion[]);
    },
    // The server refused these for good (e.g. the activity is no longer in the plan): they leave their queue without
    // being marked done, so they don't hold up the rest
    queuedCompletionsDropped(
      state,
      action: PayloadAction<
        | { queue: 'offlineActivities'; items: OfflineActivityCompletion[] }
        | { queue: 'offlineQuestionnaireAnswers'; items: OfflineQuestionnaireCompletion[] }
        | { queue: 'offlineGoals'; items: OfflineGoalCompletion[] }
      >,
    ) {
      const { queue, items } = action.payload;
      const stored = original(state)?.[queue] as unknown[] | undefined;

      (state[queue] as unknown[]) = withoutSent(stored, items as unknown[]);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(accountSwitched, (state) => {
        state.treatmentPlan = null;
        state.isTreatmentPlanOutdated = false;
      })
      // Only the deleted account's: another patient's queued work on a shared phone still waits for them
      .addCase(accountDeleted, (state, { payload: ownerId }) => {
        if (ownerId == null) {
          return;
        }

        state.offlineActivities = state.offlineActivities.filter((item) => item.owner_id !== ownerId);
        state.offlineQuestionnaireAnswers = state.offlineQuestionnaireAnswers.filter(
          (item) => item.owner_id !== ownerId,
        );

        state.offlineGoals = state.offlineGoals.filter((item) => item.owner_id !== ownerId);
      })
      // A fetch that starts now covers every update flagged so far; one flagged mid-fetch keeps the flag set
      .addMatcher(activityApi.endpoints.getTreatmentPlan.matchPending, (state) => {
        state.isTreatmentPlanOutdated = false;
      })
      .addMatcher(activityApi.endpoints.getTreatmentPlan.matchFulfilled, (state, { payload }) => {
        state.treatmentPlan = payload;
      })
      .addMatcher(activityApi.endpoints.getTreatmentPlan.matchRejected, (state, action) => {
        // `condition`: skipped because the same fetch was already running, which isn't a failure
        if (!action.meta.condition) {
          state.isTreatmentPlanOutdated = true;
        }
      });
  },
  selectors: {
    selectTreatmentPlan: (state) => state.treatmentPlan,
    selectIsTreatmentPlanOutdated: (state) => state.isTreatmentPlanOutdated,
    selectOfflineActivities: (state) => state.offlineActivities,
    selectOfflineQuestionnaireAnswers: (state) => state.offlineQuestionnaireAnswers,
    selectOfflineGoals: (state) => state.offlineGoals,
    selectTodaySummary,
    selectIsActivityCompleted: (state, activity: TreatmentPlan['activities'][number]) =>
      isActivityCompleted(activity, state),
    selectActivityCompletion: (
      state,
      activity: TreatmentPlan['activities'][number],
    ): 'synced' | 'queued' | undefined =>
      activity.completed ? 'synced' : isActivityCompleted(activity, state) ? 'queued' : undefined,
  },
});

export const { treatmentPlanMarkedOutdated } = activitySlice.actions;
const {
  activityQueued,
  questionnaireAnswerQueued,
  goalQueued,
  activitiesSent,
  questionnaireAnswersSent,
  goalsSent,
  queuedCompletionsDropped,
} = activitySlice.actions;

export const {
  selectTreatmentPlan,
  selectIsTreatmentPlanOutdated,
  selectOfflineActivities,
  selectOfflineQuestionnaireAnswers,
  selectOfflineGoals,
  selectIsActivityCompleted,
  selectActivityCompletion,
} = activitySlice.selectors;
export const selectTodayActivitySummary = activitySlice.selectors.selectTodaySummary;

// The queues' items the signed-in patient queued (see `queue-owner.ts`); only these are sent
export const selectOwnOfflineActivities = (state: RootState) =>
  selectOfflineActivities(state).filter((item) => isOwnWork(item.owner_id, state));
export const selectOwnOfflineQuestionnaireAnswers = (state: RootState) =>
  selectOfflineQuestionnaireAnswers(state).filter((item) => isOwnWork(item.owner_id, state));
export const selectOwnOfflineGoals = (state: RootState) =>
  selectOfflineGoals(state).filter((item) => isOwnWork(item.owner_id, state));

// Fetches the plan whether or not a screen is subscribed, so the persisted copy is updated. Resolves `true` once
// it's loaded (joining a fetch already running). Treatment plans are for patients only: callers gate on that.
const refreshTreatmentPlan = createAppAsyncThunk(
  'activity/refreshTreatmentPlan',
  async (_: void, { dispatch, getState }) => {
    const languageId = selectLanguageId(getState());

    // A fetch already running (Home or Activities loading the plan) would make this one skipped as a duplicate, and
    // it may have started before the update it's fetched for: wait for it, then fetch again
    await dispatch(activityApi.util.getRunningQueryThunk('getTreatmentPlan', languageId));
    const result = await dispatch(
      activityApi.endpoints.getTreatmentPlan.initiate(languageId, {
        subscribe: false,
        forceRefetch: true,
      }),
    );

    return result.isSuccess;
  },
);

// On start, sign-in, reconnect and each return to the app, without waiting for a treatment plan push (one can be
// lost: notifications off, no Play services, the server failing to send). The reminders are built from the saved plan.
// A fetch already running is recent enough, so this doesn't fetch twice when Home loads the plan at the same time.
export const reloadTreatmentPlan = createAppAsyncThunk(
  'activity/reloadTreatmentPlan',
  async (_: void, { dispatch, getState }) => {
    const languageId = selectLanguageId(getState());
    const running = dispatch(activityApi.util.getRunningQueryThunk('getTreatmentPlan', languageId));

    if (running) {
      await running;
      return;
    }

    await dispatch(
      activityApi.endpoints.getTreatmentPlan.initiate(languageId, { subscribe: false, forceRefetch: true }),
    );
  },
);

let isRefreshingOutdatedPlan = false;

// Fetches the plan while it's flagged outdated: an update pushed during a fetch may not be in that response, so it
// fetches again. Stops on a failure (the flag stays set for the next try). Call it on app start, resume, reconnect
// and after a treatment plan push, once online with an up-to-date session.
export const refreshOutdatedTreatmentPlan = createAppAsyncThunk(
  'activity/refreshOutdatedTreatmentPlan',
  async (_: void, { dispatch, getState }) => {
    isRefreshingOutdatedPlan = true;
    try {
      while (selectIsTreatmentPlanOutdated(getState())) {
        if (!(await dispatch(refreshTreatmentPlan()).unwrap())) {
          break;
        }
      }
    } finally {
      isRefreshingOutdatedPlan = false;
    }
  },
  { condition: () => !isRefreshingOutdatedPlan },
);

// Same definition of "online" as the store's reconnect listener
const isOnline = async () => {
  const state = await NetInfo.fetch();

  return !!state.isConnected && state.isInternetReachable !== false;
};

// What happened to a completion: sent, queued for the next sync (offline, unreachable or a server fault), refused by
// the server (an error toast is shown), or ignored because the same completion is already running (a repeated tap:
// the first one decides)
type CompletionOutcome = 'sent' | 'queued' | 'failed' | 'ignored';

// Completions running, by `key`: the button stays enabled until the overlay shows (after the connection check)
// and offline there's no overlay, so a double tap reaches the thunk twice
const runningCompletions = new Set<string>();

const sendOrQueue = async (
  dispatch: AppDispatch,
  key: string,
  send: () => Promise<unknown>,
  queue: () => void,
  sent: () => void,
): Promise<CompletionOutcome> => {
  if (runningCompletions.has(key)) {
    return 'ignored';
  }

  runningCompletions.add(key);
  try {
    const outcome = await sendOrQueueOnce(dispatch, send, queue, sent);

    // Focus stays on the button pressed, or the screen closes: screen readers hear the result ("Completed", or "Completed, Sync Pending" offline).
    // A refusal is announced by its error toast.
    if (outcome === 'sent' || outcome === 'queued') {
      AccessibilityInfo.announceForAccessibility(
        [i18n.t('common.completed'), outcome === 'queued' && i18n.t('common.sync_pending')].filter(Boolean).join(', '),
      );
    }

    return outcome;
  } finally {
    runningCompletions.delete(key);
  }
};

const sendOrQueueOnce = async (
  dispatch: AppDispatch,
  send: () => Promise<unknown>,
  queue: () => void,
  sent: () => void,
): Promise<CompletionOutcome> => {
  if (!(await isOnline())) {
    queue();
    return 'queued';
  }

  let error: ApiError | undefined;

  dispatch(loadingStarted());
  try {
    await send();
  } catch (caught) {
    error = caught as ApiError;
  } finally {
    dispatch(loadingFinished());
  }

  // Only a refusal of the work itself (4xx, `success: false`) is shown as an error and not kept
  if (isKeptForRetry(error)) {
    queue();
    return 'queued';
  }

  if (error) {
    toast.error(getApiErrorMessage(error));
    return 'failed';
  }

  // Shown done at once, then the plan is reloaded even with no screen subscribed
  sent();
  dispatch(refreshTreatmentPlan());
  return 'sent';
};

export const completeActivity = createAppAsyncThunk(
  'activity/completeActivity',
  (item: ActivityCompletion, { dispatch, getState }) =>
    sendOrQueue(
      dispatch,
      `activity-${item.id}`,
      () => dispatch(activityApi.endpoints.completeActivities.initiate([item])).unwrap(),
      () => dispatch(activityQueued({ ...item, owner_id: selectQueueOwnerId(getState()) })),
      () => dispatch(activitiesSent([item])),
    ),
);

export const completeQuestionnaire = createAppAsyncThunk(
  'activity/completeQuestionnaire',
  (item: QuestionnaireCompletion, { dispatch, getState }) =>
    sendOrQueue(
      dispatch,
      `questionnaire-${item.id}`,
      () => dispatch(activityApi.endpoints.completeQuestionnaires.initiate([item])).unwrap(),
      () => dispatch(questionnaireAnswerQueued({ ...item, owner_id: selectQueueOwnerId(getState()) })),
      () => dispatch(questionnaireAnswersSent([item])),
    ),
);

export const completeGoal = createAppAsyncThunk(
  'activity/completeGoal',
  (item: GoalCompletion, { dispatch, getState }) =>
    sendOrQueue(
      dispatch,
      `goal-${item.goal_id}-${item.week}-${item.day}`,
      () => dispatch(activityApi.endpoints.completeGoals.initiate([item])).unwrap(),
      () => dispatch(goalQueued({ ...item, owner_id: selectQueueOwnerId(getState()) })),
      () => dispatch(goalsSent([item])),
    ),
);

// Each queue is sent in one request, then (`*Sent`) its items are marked done in the saved plan and leave the queue,
// then the plan reloads. A failed send keeps the queue, unless the server refused the batch for good
// (`isPermanentRefusal`): then each item is sent on its own and the refused ones are dropped rather than holding up
// the rest, as `sendQueue` / `refusalsToGiveUp` decide (src/sync/queue-policy.ts); every item refused alike may be
// the session, account or routes, and then they all stay. One sync per queue at a time, so a completion queued
// mid-sync doesn't send the in-flight items twice. Only the signed-in patient's items are sent.
const syncingQueues = new Set<string>();

const syncQueue = async <T>(
  name: string,
  queue: T[],
  send: (items: T[]) => Promise<unknown>,
  onSent: (items: T[]) => void,
  onDropped: (items: T[]) => void,
  dispatch: AppDispatch,
) => {
  let hasChanged = false;

  syncingQueues.add(name);
  try {
    const { hasSentAny, givenUp } = await sendQueue(queue, send, onSent);

    hasChanged = hasSentAny;
    // Refused for good (`refusalsToGiveUp`): dropped, with one toast giving the first reason
    if (givenUp.length) {
      onDropped(givenUp.map(({ item }) => item));
      toast.error(getApiErrorMessage(givenUp[0].error));
      hasChanged = true;
    }
  } finally {
    syncingQueues.delete(name);
  }

  if (hasChanged) {
    await dispatch(refreshTreatmentPlan());
  }
};

export const syncOfflineActivities = createAppAsyncThunk(
  'activity/syncOfflineActivities',
  async (_: void, { dispatch, getState }) => {
    await syncQueue(
      'activities',
      selectOwnOfflineActivities(getState()),
      (items) => dispatch(activityApi.endpoints.completeActivities.initiate(items.map(withoutOwner))).unwrap(),
      (items) => dispatch(activitiesSent(items)),
      (items) => dispatch(queuedCompletionsDropped({ queue: 'offlineActivities', items })),
      dispatch,
    );
  },
  {
    condition: (_, { getState }) =>
      !syncingQueues.has('activities') && selectOwnOfflineActivities(getState()).length > 0,
  },
);

export const syncOfflineQuestionnaireAnswers = createAppAsyncThunk(
  'activity/syncOfflineQuestionnaireAnswers',
  async (_: void, { dispatch, getState }) => {
    await syncQueue(
      'questionnaires',
      selectOwnOfflineQuestionnaireAnswers(getState()),
      (items) => dispatch(activityApi.endpoints.completeQuestionnaires.initiate(items.map(withoutOwner))).unwrap(),
      (items) => dispatch(questionnaireAnswersSent(items)),
      (items) => dispatch(queuedCompletionsDropped({ queue: 'offlineQuestionnaireAnswers', items })),
      dispatch,
    );
  },
  {
    condition: (_, { getState }) =>
      !syncingQueues.has('questionnaires') && selectOwnOfflineQuestionnaireAnswers(getState()).length > 0,
  },
);

export const syncOfflineGoals = createAppAsyncThunk(
  'activity/syncOfflineGoals',
  async (_: void, { dispatch, getState }) => {
    await syncQueue(
      'goals',
      selectOwnOfflineGoals(getState()),
      (items) => dispatch(activityApi.endpoints.completeGoals.initiate(items.map(withoutOwner))).unwrap(),
      (items) => dispatch(goalsSent(items)),
      (items) => dispatch(queuedCompletionsDropped({ queue: 'offlineGoals', items })),
      dispatch,
    );
  },
  { condition: (_, { getState }) => !syncingQueues.has('goals') && selectOwnOfflineGoals(getState()).length > 0 },
);
