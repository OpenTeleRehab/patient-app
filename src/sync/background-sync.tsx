import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useResumeCount } from '@/hooks/use-resume-count';
import { useCanSync, useOfflineRelogin } from '@/session/use-session';
import {
  refreshOutdatedTreatmentPlan,
  reloadTreatmentPlan,
  selectIsTreatmentPlanOutdated,
  selectOwnOfflineActivities,
  selectOwnOfflineGoals,
  selectOwnOfflineQuestionnaireAnswers,
  syncOfflineActivities,
  syncOfflineGoals,
  syncOfflineQuestionnaireAnswers,
} from '@/store/activity-slice';
import { refreshAppointmentList } from '@/store/api/appointment-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  selectOwnOfflineInterviews,
  selectOwnPendingPatients,
  selectOwnPendingSupplementaryRemovals,
  syncOfflineRemovePendingSupplementary,
  syncPatientsOffline,
} from '@/store/patient-thunks';
import { selectIsHealthWorker, selectIsPatient } from '@/store/session-slice';

// Every activation, also the inactive step of opening Quick Settings: queued work is cheap to retry
function useActivationCount() {
  const [resumeCount, setResumeCount] = useState(0);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setResumeCount((count) => count + 1);
      }
    });

    return () => subscription.remove();
  }, []);

  return resumeCount;
}

function useHealthWorkerSync(canSync: boolean, resumeCount: number) {
  const dispatch = useAppDispatch();
  const pendingPatients = useAppSelector((state) => selectOwnPendingPatients(state).length);
  const offlineInterviews = useAppSelector((state) => selectOwnOfflineInterviews(state).length);
  const pendingRemovals = useAppSelector((state) => selectOwnPendingSupplementaryRemovals(state).length);

  useEffect(() => {
    if (canSync) {
      dispatch(syncPatientsOffline());
      dispatch(syncOfflineRemovePendingSupplementary());
    }
  }, [canSync, dispatch, resumeCount]);

  // Something queued while already online: send it now. Not when a queue empties, which would reload twice;
  // the thunks' own guards drop a call while a sync is already running.
  useEffect(() => {
    if (canSync && (pendingPatients > 0 || offlineInterviews > 0)) {
      dispatch(syncPatientsOffline());
    }
  }, [canSync, dispatch, pendingPatients, offlineInterviews]);

  useEffect(() => {
    if (canSync && pendingRemovals > 0) {
      dispatch(syncOfflineRemovePendingSupplementary());
    }
  }, [canSync, dispatch, pendingRemovals]);
}

function usePatientSync(canSync: boolean, resumeCount: number) {
  const dispatch = useAppDispatch();
  const offlineActivities = useAppSelector((state) => selectOwnOfflineActivities(state).length);
  const offlineAnswers = useAppSelector((state) => selectOwnOfflineQuestionnaireAnswers(state).length);
  const offlineGoals = useAppSelector((state) => selectOwnOfflineGoals(state).length);
  const isPlanOutdated = useAppSelector(selectIsTreatmentPlanOutdated);

  // Each thunk only runs when its queue has items and no sync of it is running
  useEffect(() => {
    if (canSync) {
      dispatch(syncOfflineActivities());
      dispatch(syncOfflineQuestionnaireAnswers());
      dispatch(syncOfflineGoals());
    }
  }, [canSync, dispatch, resumeCount, offlineActivities, offlineAnswers, offlineGoals]);

  // The plan and appointments reload on opening the app and on each real return to it, besides their pushes, so the
  // reminders built from their saved copies catch up with a push that was lost. Opened offline, they reload once it
  // can sync; a reconnect alone doesn't reload (pushes held back meanwhile arrive then).
  const returnCount = useResumeCount();
  const isReloadDue = useRef(true);

  useEffect(() => {
    isReloadDue.current = true;
  }, [returnCount]);

  useEffect(() => {
    if (canSync && isReloadDue.current) {
      isReloadDue.current = false;
      dispatch(reloadTreatmentPlan());
      refreshAppointmentList(dispatch);
    }
  }, [canSync, dispatch, returnCount]);

  useEffect(() => {
    if (canSync && isPlanOutdated) {
      dispatch(refreshOutdatedTreatmentPlan());
    }
  }, [canSync, dispatch, resumeCount, isPlanOutdated]);
}

function HealthWorkerSync({ resumeCount }: { resumeCount: number }) {
  useHealthWorkerSync(useCanSync(), resumeCount);
  return null;
}

function PatientSync({ resumeCount }: { resumeCount: number }) {
  usePatientSync(useCanSync(), resumeCount);
  return null;
}

export function BackgroundSync() {
  const isPatient = useAppSelector(selectIsPatient);
  const isHealthWorker = useAppSelector(selectIsHealthWorker);
  const resumeCount = useActivationCount();

  useOfflineRelogin();

  if (isHealthWorker) {
    return <HealthWorkerSync resumeCount={resumeCount} />;
  }

  if (isPatient) {
    return <PatientSync resumeCount={resumeCount} />;
  }

  return null;
}
