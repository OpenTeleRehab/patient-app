import { isPermanentRefusal } from '@/errors/api-error-message';
import type { AppDispatch, RootState } from '@/store';
import type { ApiError } from '@/store/api/base-query';
import { patientApi } from '@/store/api/patient-api';
import { screeningQuestionnaireApi } from '@/store/api/screening-questionnaire-api';
import { transferApi } from '@/store/api/transfer-api';
import {
  patientChanged,
  patientCreatedOffline,
  patientCreateSynced,
  patientStatusChanged,
  patientUpdatedOffline,
  pendingSupplementaryRemovalsSynced,
  selectOfflineRemovePendingSupplementary,
  selectPhcWorkerPatients,
} from '@/store/patient-slice';
import { isOwnWork } from '@/store/queue-owner';
import {
  offlineInterviewRejected,
  offlineInterviewsSynced,
  offlineInterviewsUserChanged,
  selectOfflineInterviews,
} from '@/store/screening-questionnaire-slice';
import { createAppAsyncThunk } from '@/store/thunk';
import { selectProfile } from '@/store/user-slice';
import { type Refusal, refusalsToGiveUp, sendQueue } from '@/sync/queue-policy';
import { OFFLINE_STATUS, type PatientInput, type PhcWorkerPatient } from '@/types/patient';
import type { OfflineInterview } from '@/types/screening-questionnaire';
import { needsSyncFix } from '@/utils/patient';

// Dispatch the syncs only online with a real session, not the offline login's placeholder token

// Background refreshes: the persisted slices are updated even when no screen is subscribed
const refreshTransfers = (dispatch: AppDispatch) =>
  dispatch(transferApi.endpoints.getTransfers.initiate(undefined, { subscribe: false, forceRefetch: true }));

const refreshPatients = (dispatch: AppDispatch, getState: () => RootState) => {
  const phcWorkerId = selectProfile(getState())?.id;

  if (phcWorkerId) {
    dispatch(patientApi.endpoints.getPhcWorkerPatients.initiate(phcWorkerId, { subscribe: false, forceRefetch: true }));
  }
};

// The signed-in health worker's queued work (see `queue-owner.ts`). Patients are theirs by `phc_worker_id`, set
// when created offline (and the patient's own worker when edited offline).
export const selectOwnPendingPatients = (state: RootState) =>
  selectPhcWorkerPatients(state).filter(
    (patient) =>
      (patient.status === OFFLINE_STATUS.PENDING_CREATE || patient.status === OFFLINE_STATUS.PENDING_UPDATE) &&
      patient.phc_worker_id === selectProfile(state)?.id,
  );

// Refused ones (`rejected-create`) aren't sent again, so they don't count as work to sync
export const selectOwnOfflineInterviews = (state: RootState) =>
  selectOfflineInterviews(state).filter(
    (item) => isOwnWork(item.owner_id, state) && item.status !== OFFLINE_STATUS.REJECTED_CREATE,
  );

export const selectOwnPendingSupplementaryRemovals = (state: RootState) =>
  selectOfflineRemovePendingSupplementary(state).filter((item) => isOwnWork(item.owner_id, state));

// One run at a time (the sync, `saveUnsyncedPatient` and the background sync's triggers can start one together),
// so an interview is never sent twice
let isSyncingInterviews = false;

// Sends the queued interviews (except those of patients held back as duplicates or not created on the server yet).
// Each one leaves the queue as soon as the server has it, so a run cut short (the app killed) doesn't send it again;
// the sent copy goes into the saved history at once (`submitInterview` in the slice), so the history list doesn't
// lose it, and the histories are reloaded afterwards.
const syncOfflineInterviews = createAppAsyncThunk(
  'screeningQuestionnaire/syncOfflineInterviews',
  async (_: void, { dispatch, getState }) => {
    isSyncingInterviews = true;
    try {
      const sent: OfflineInterview[] = [];
      const ready = selectOwnOfflineInterviews(getState()).filter(
        (item) => item.status !== OFFLINE_STATUS.USER_DUPLICATE && typeof item.userId === 'number',
      );

      const { givenUp } = await sendQueue(
        ready,
        ([item]) =>
          dispatch(
            screeningQuestionnaireApi.endpoints.submitInterview.initiate({
              questionnaireId: item.questionnaire_id,
              userId: item.userId as number,
              answers: item.answers,
            }),
          ).unwrap(),
        (items) => {
          dispatch(offlineInterviewsSynced(items));
          sent.push(...items);
        },
        { oneByOne: true },
      );

      // Refused for good (`refusalsToGiveUp`: not when every one was refused alike, which points at the account):
      // kept (it's clinical data) but marked, shown as failed in the history, and not sent again on every sync.
      // The rest stay queued for the next sync.
      givenUp.forEach(({ item, error }) =>
        dispatch(offlineInterviewRejected({ interview: item, syncError: error.message })),
      );

      const histories = new Map(sent.map((item) => [`${item.userId}_${item.questionnaire_id}`, item]));

      await Promise.all(
        [...histories.values()].map(({ userId, questionnaire_id }) =>
          dispatch(
            screeningQuestionnaireApi.endpoints.getInterviewHistory.initiate(
              { userId: userId as number, questionnaireId: questionnaire_id },
              { subscribe: false, forceRefetch: true },
            ),
          ),
        ),
      );
    } finally {
      isSyncingInterviews = false;
    }
  },
  { condition: () => !isSyncingInterviews },
);

// Syncs patients created or edited offline, one by one. A phone number already taken marks the patient
// `duplicate-*` (and holds back the interviews of a patient being created) for the health worker to fix; any other
// refusal marks it `rejected-*` with the server's message (as `refusalsToGiveUp` decides), also for them to fix,
// instead of retrying it forever.
// Unreachable, a server fault or an expired session keeps it pending.
const syncOfflinePatients = async (
  offlinePatients: PhcWorkerPatient[],
  dispatch: AppDispatch,
  getState: () => RootState,
) => {
  // Patients the server answered for (saved, or found a duplicate), and the ones it refused: marked failed only as
  // `refusalsToGiveUp` decides, so an account-level refusal (a 403 for the account, a 404 for a renamed route) leaves
  // them all pending instead of failed, to be fixed one by one
  let hasAnsweredAny = false;
  const refused: Refusal<PhcWorkerPatient>[] = [];

  for (const item of offlinePatients) {
    const isUpdate = item.status === OFFLINE_STATUS.PENDING_UPDATE;

    try {
      const phoneExists = await dispatch(
        patientApi.endpoints.checkPatientPhone.initiate(
          { phone: item.phone, patient_id: isUpdate ? item.id : null },
          { subscribe: false, forceRefetch: true },
        ),
      ).unwrap();

      if (phoneExists) {
        hasAnsweredAny = true;
        dispatch(
          patientStatusChanged({
            id: item.id,
            status: isUpdate ? OFFLINE_STATUS.DUPLICATE_UPDATE : OFFLINE_STATUS.DUPLICATE_CREATE,
          }),
        );

        if (!isUpdate) {
          dispatch(offlineInterviewsUserChanged({ fromUserId: item.id, status: OFFLINE_STATUS.USER_DUPLICATE }));
        }
      } else if (isUpdate) {
        await dispatch(patientApi.endpoints.updatePatient.initiate({ id: item.id, patient: item })).unwrap();
        hasAnsweredAny = true;
        dispatch(patientStatusChanged({ id: item.id, status: OFFLINE_STATUS.SUCCESS }));
        refreshTransfers(dispatch);
      } else {
        const created = await dispatch(patientApi.endpoints.createPatient.initiate(item)).unwrap();

        hasAnsweredAny = true;
        // Interviews taken for the local patient now belong to the server one
        dispatch(
          offlineInterviewsUserChanged({
            fromUserId: item.id,
            toUserId: created.id,
            status: OFFLINE_STATUS.PENDING_CREATE,
          }),
        );

        dispatch(patientCreateSynced({ localId: item.id, id: created.id }));
        refreshTransfers(dispatch);
      }
    } catch (error) {
      if (isPermanentRefusal(error)) {
        refused.push({ item, error });
      } else if ((error as ApiError | undefined)?.kind === 'network') {
        // Offline now: the rest can't go either
        break;
      }
      // Otherwise it stays pending for the next sync
    }
  }

  refusalsToGiveUp(refused, hasAnsweredAny, { notFoundIsItem: true }).forEach(({ item, error }) =>
    dispatch(
      patientStatusChanged({
        id: item.id,
        status:
          item.status === OFFLINE_STATUS.PENDING_UPDATE
            ? OFFLINE_STATUS.REJECTED_UPDATE
            : OFFLINE_STATUS.REJECTED_CREATE,
        syncError: error.message,
      }),
    ),
  );
};

// Re-entrancy guard: connectivity flapping must not start a second sync that creates the same patients twice
let isSyncingPatients = false;

// The sync and an online save of a patient not on the server yet run one at a time: otherwise the sync (working from
// its own copy of the list) and the form could both create the same patient
let patientWork: Promise<unknown> | undefined;
const runPatientWork = async <T>(work: () => Promise<T>): Promise<T> => {
  while (patientWork) {
    await patientWork.catch(() => undefined);
  }

  const run = work();

  patientWork = run;
  try {
    return await run;
  } finally {
    if (patientWork === run) {
      patientWork = undefined;
    }
  }
};

export const syncPatientsOffline = createAppAsyncThunk(
  'patient/syncOffline',
  async (_: void, { dispatch, getState }) => {
    isSyncingPatients = true;
    try {
      await runPatientWork(async () => {
        const offlinePatients = selectOwnPendingPatients(getState());
        const hadOfflineInterviews = selectOwnOfflineInterviews(getState()).length > 0;

        if (offlinePatients.length) {
          await syncOfflinePatients(offlinePatients, dispatch, getState);
        }

        if (selectOwnOfflineInterviews(getState()).length) {
          await dispatch(syncOfflineInterviews());
        }

        if (offlinePatients.length || hadOfflineInterviews) {
          refreshPatients(dispatch, getState);
        }
      });
    } finally {
      isSyncingPatients = false;
    }
  },
  { condition: () => !isSyncingPatients },
);

// Saves, online, a patient the sync hasn't put on the server: one created offline (local uuid id: `pending-create`,
// `duplicate-create` or `rejected-create`) is created, and its queued interviews then sent; a `duplicate-update` or
// `rejected-update` is updated. The screen has checked the phone number. Waits for a running sync, which may have
// created the patient meanwhile (then it's updated). Rejects with the `ApiError` so the screen can show the server's
// message.
const saveUnsyncedPatient = createAppAsyncThunk<
  void,
  { patient: PhcWorkerPatient; input: PatientInput },
  { rejectValue: ApiError }
>('patient/saveUnsynced', ({ patient, input }, { dispatch, getState, rejectWithValue }) =>
  runPatientWork(async () => {
    const current =
      selectPhcWorkerPatients(getState()).find((item) => item.id === patient.id || item.local_id === patient.id) ??
      patient;

    try {
      if (typeof current.id === 'string') {
        const created = await dispatch(patientApi.endpoints.createPatient.initiate(input)).unwrap();

        dispatch(
          offlineInterviewsUserChanged({
            fromUserId: current.id,
            toUserId: created.id,
            status: OFFLINE_STATUS.PENDING_CREATE,
          }),
        );

        dispatch(patientCreateSynced({ localId: current.id, id: created.id }));
        dispatch(patientChanged({ id: created.id, patient: input }));
        if (selectOwnOfflineInterviews(getState()).length) {
          await dispatch(syncOfflineInterviews());
        }
      } else {
        await dispatch(patientApi.endpoints.updatePatient.initiate({ id: current.id, patient: input })).unwrap();
        dispatch(patientChanged({ id: current.id, patient: input }));
        dispatch(patientStatusChanged({ id: current.id, status: OFFLINE_STATUS.SUCCESS }));
      }

      refreshPatients(dispatch, getState);
    } catch (error) {
      return rejectWithValue(error as ApiError);
    }
  }),
);

type SavePatientOutcome = 'savedOffline' | 'phoneTaken' | 'created' | 'updated';

// Without `canSync` (offline, or an offline login) it's saved on the device for the sync to send. Online, a patient
// the sync gave up on or not on the server yet goes through `saveUnsyncedPatient`. Rejects with the `ApiError` so
// the screen can show the server's message.
export const savePatient = createAppAsyncThunk<
  SavePatientOutcome,
  { patient?: PhcWorkerPatient; input: PatientInput; canSync: boolean },
  { rejectValue: ApiError }
>('patient/save', async ({ patient, input, canSync }, { dispatch, getState, rejectWithValue }) => {
  if (!canSync) {
    const profile = selectProfile(getState());

    if (patient) {
      dispatch(patientUpdatedOffline({ id: patient.id, patient: input }));
    } else if (profile) {
      dispatch(patientCreatedOffline({ ...input, phc_worker_id: profile.id }));
    }

    return 'savedOffline';
  }

  // Created offline and not on the server yet (pending, or refused by the sync)
  const isLocal = typeof patient?.id === 'string';

  try {
    const isTaken = await dispatch(
      patientApi.endpoints.checkPatientPhone.initiate(
        {
          phone: input.phone,
          // A patient not created on the server yet (local uuid) has no id there to leave out
          patient_id: patient && typeof patient.id === 'number' ? patient.id : null,
        },
        { subscribe: false, forceRefetch: true },
      ),
    ).unwrap();

    if (isTaken) {
      return 'phoneTaken';
    }

    if (patient && (needsSyncFix(patient) || isLocal)) {
      await dispatch(saveUnsyncedPatient({ patient, input })).unwrap();
      return isLocal ? 'created' : 'updated';
    }

    if (patient) {
      await dispatch(patientApi.endpoints.updatePatient.initiate({ id: patient.id, patient: input })).unwrap();
      dispatch(patientChanged({ id: patient.id, patient: input }));
      return 'updated';
    }

    await dispatch(patientApi.endpoints.createPatient.initiate(input)).unwrap();
    return 'created';
  } catch (error) {
    return rejectWithValue(error as ApiError);
  }
});

// One run at a time: the background sync dispatches it from two effects that can fire together
let isSyncingRemovals = false;

// Each withdrawal leaves the queue once answered: sent, or refused for good (`isPermanentRefusal`, e.g. already
// withdrawn or answered: retrying can't help). Unreachable, a server fault, an expired session, or every one refused
// alike (the account or the server's routes, not the withdrawals) keeps it for the next sync.
export const syncOfflineRemovePendingSupplementary = createAppAsyncThunk(
  'patient/syncOfflineRemovePendingSupplementary',
  async (_: void, { dispatch, getState }) => {
    isSyncingRemovals = true;
    try {
      const { hasSentAny, givenUp } = await sendQueue(
        selectOwnPendingSupplementaryRemovals(getState()).map((item) => item.transfer_id),
        ([transferId]) => dispatch(patientApi.endpoints.deletePendingSupplementary.initiate(transferId)).unwrap(),
        (transferIds) => dispatch(pendingSupplementaryRemovalsSynced(transferIds)),
        { oneByOne: true },
      );

      // Refused for good (`refusalsToGiveUp`): retrying can't help, so they leave the queue
      if (givenUp.length) {
        dispatch(pendingSupplementaryRemovalsSynced(givenUp.map(({ item }) => item)));
      }

      if (hasSentAny || givenUp.length) {
        await refreshTransfers(dispatch);
      }
    } finally {
      isSyncingRemovals = false;
    }
  },
  {
    condition: (_, { getState }) => !isSyncingRemovals && selectOwnPendingSupplementaryRemovals(getState()).length > 0,
  },
);
