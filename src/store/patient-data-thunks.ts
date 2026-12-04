import { isApiError } from '@/errors/api-error-message';
import { downloadApiError } from '@/errors/download-error';
import { reportError } from '@/errors/report-error';
import type { AppDispatch, RootState } from '@/store';
import { type ApiError, getApiRequest } from '@/store/api/base-query';
import { patientDataApi } from '@/store/api/patient-data-api';
import { runWithSessionRecovery } from '@/store/api/session-recovery';
import { createAppAsyncThunk, type RejectsWithApiError } from '@/store/thunk';
import type { TreatmentPlan } from '@/types/activity';
import type { PatientDataExport } from '@/types/patient-data';
import {
  chooseDownloadDestination,
  type DownloadDestination,
  DownloadFailedError,
  type DownloadPlace,
  downloadTo,
} from '@/utils/downloads';
import { downloadTimestamp, safeFileName } from '@/utils/file-name';

const sessionToken = (getState: () => RootState) => getState().session.session?.accessToken || undefined;

// Downloads don't go through the base query, so a 401 here gets the same shared re-login and one retry an API call
// gets; otherwise an expired token failed every download until some other request renewed it. The headers are read
// on each attempt, so the retry carries the new token.
async function downloadFromPatientApi(
  getState: () => RootState,
  url: string,
  fileName: string,
  destination: DownloadDestination,
) {
  const attempt = async (): Promise<{ error?: ApiError; failure?: DownloadFailedError }> => {
    try {
      await downloadTo(url, fileName, destination, getApiRequest('patient', getState()).headers);
      return {};
    } catch (error) {
      if (error instanceof DownloadFailedError && error.status === 401) {
        return { error: { kind: 'rejected', status: 401 }, failure: error };
      }

      throw error;
    }
  };

  const { failure } = await runWithSessionRecovery(attempt, sessionToken(getState), () => sessionToken(getState));

  if (failure) {
    throw failure;
  }
}

const EXPORT_POLL_INTERVAL_MS = 3_000;
// The server stops an export after 15 minutes; it may also wait for others to finish first
const EXPORT_MAX_WAIT_MS = 30 * 60_000;
// In a row: a short loss of connection while the server works doesn't matter
const EXPORT_MAX_NETWORK_ERRORS = 10;

// A server without the export job answers 405, as the path matches another of its routes, or 404
const isExportJobMissing = (error: unknown) =>
  isApiError(error) && error.kind === 'rejected' && (error.status === 404 || error.status === 405);

// Resolves the path of the zip once the server has built it. Throws the `ApiError` when it can't.
async function preparePatientData(dispatch: AppDispatch, timezone: string): Promise<string> {
  let dataExport: PatientDataExport;

  try {
    dataExport = await dispatch(patientDataApi.endpoints.startPatientDataExport.initiate({ timezone })).unwrap();
  } catch (error) {
    if (isExportJobMissing(error)) {
      return `/patient/profile/export?timezone=${encodeURIComponent(timezone)}`;
    }

    throw error;
  }

  const { id } = dataExport;
  const startedAt = Date.now();
  let networkErrors = 0;

  while (dataExport.status === 'IN_PROGRESS') {
    if (Date.now() - startedAt > EXPORT_MAX_WAIT_MS) {
      throw { kind: 'rejected', status: 504, message: 'The patient data export took too long' } satisfies ApiError;
    }

    await new Promise((resolve) => setTimeout(resolve, EXPORT_POLL_INTERVAL_MS));

    try {
      dataExport = await dispatch(
        patientDataApi.endpoints.getPatientDataExport.initiate(id, { subscribe: false, forceRefetch: true }),
      ).unwrap();

      networkErrors = 0;
    } catch (error) {
      networkErrors += 1;

      if (!isApiError(error) || error.kind !== 'network' || networkErrors >= EXPORT_MAX_NETWORK_ERRORS) {
        throw error;
      }
    }
  }

  if (dataExport.status === 'FAILED') {
    throw { kind: 'rejected', status: 500, message: 'The patient data export failed' } satisfies ApiError;
  }

  return `/patient/data-export/${id}/download`;
}

// Resolves where the zip was saved, so the screen can say where to find it, or undefined when the user cancels
// choosing a folder (only asked on Android 9 and older). A failed download rejects with its `ApiError`; a failed
// save is thrown.
export const downloadPatientData = createAppAsyncThunk<DownloadPlace | undefined, void, RejectsWithApiError>(
  'patient/downloadData',
  async (_, { dispatch, getState, rejectWithValue }) => {
    const { baseUrl } = getApiRequest('patient', getState());

    if (!baseUrl) {
      throw new Error('No base URL configured for the patient API');
    }

    const destination = await chooseDownloadDestination();

    if (!destination) {
      return undefined;
    }

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    try {
      const path = await preparePatientData(dispatch, timezone);

      await downloadFromPatientApi(
        getState,
        `${baseUrl}${path}`,
        `${downloadTimestamp()}_patient_data.zip`,
        destination,
      );
    } catch (error) {
      const apiError = isApiError(error) ? error : downloadApiError(error);

      if (apiError) return rejectWithValue(apiError);
      throw error;
    }

    return destination.place;
  },
);

type MaterialFile = { id: number; fileName?: string; fileGroupType?: string };

// `isSaved` is false when the user cancels choosing a folder (only asked on Android 9 and older). A material the
// server can't deliver is counted in `failedFiles` rather than failing the rest: the plan itself is what matters most.
// A failed plan download rejects with its `ApiError`; a failed save is thrown.
export const downloadTreatmentPlan = createAppAsyncThunk<
  { isSaved: boolean; failedFiles: number },
  TreatmentPlan,
  RejectsWithApiError
>('patient/downloadTreatmentPlan', async (plan, { getState, rejectWithValue }) => {
  const patientApi = getApiRequest('patient', getState());
  const adminApi = getApiRequest('admin', getState());

  if (!patientApi.baseUrl) {
    throw new Error('No base URL configured for the patient API');
  }

  const destination = await chooseDownloadDestination();

  if (!destination) {
    return { isSaved: false, failedFiles: 0 };
  }

  let failedFiles = 0;
  const timestamp = downloadTimestamp();
  const materials = plan.activities.filter(
    (activity) =>
      activity.type === 'material' &&
      activity.file &&
      (activity.file as MaterialFile).fileGroupType !== 'common.type.image',
  );
  // The same material can be scheduled on several days: once is enough
  const files = new Map(materials.map((activity) => [(activity.file as MaterialFile).id, activity]));

  if (adminApi.baseUrl) {
    for (const [id, material] of files) {
      const file = material.file as MaterialFile;

      try {
        await downloadTo(
          `${adminApi.baseUrl}/file/${id}`,
          safeFileName(`${timestamp}-${material.title}-${(file.fileName ?? String(id)).toLowerCase()}`),
          destination,
        );
      } catch (error) {
        if (!(error instanceof DownloadFailedError)) {
          throw error;
        }

        failedFiles += 1;
        reportError(error, { action: 'downloadTreatmentPlan', fileId: id });
      }
    }
  }

  try {
    await downloadFromPatientApi(
      getState,
      `${patientApi.baseUrl}/treatment-plan/on-going/export`,
      safeFileName(`${timestamp}-${plan.name.toLowerCase()}.pdf`),
      destination,
    );
  } catch (error) {
    const apiError = downloadApiError(error);

    if (apiError) return rejectWithValue(apiError);
    throw error;
  }

  return { isSaved: true, failedFiles };
});

// Resolves false when the user cancels choosing a folder (only asked on Android 9 and older)
export const downloadMaterialFile = createAppAsyncThunk(
  'patient/downloadMaterialFile',
  async (file: { id: number; fileName?: string }, { getState }) => {
    const { baseUrl } = getApiRequest('admin', getState());

    if (!baseUrl) {
      throw new Error('No base URL configured for the admin API');
    }

    const destination = await chooseDownloadDestination();

    if (!destination) {
      return false;
    }

    await downloadTo(`${baseUrl}/file/${file.id}`, safeFileName(file.fileName ?? `file-${file.id}`), destination);
    return true;
  },
);
