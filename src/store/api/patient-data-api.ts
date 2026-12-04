import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { PatientDataExport } from '@/types/patient-data';

// The zip of "Download my data" is built by a job on the server; `downloadPatientData` downloads it when it's ready
export const patientDataApi = api.injectEndpoints({
  endpoints: (build) => ({
    // Answers with the export already running, or ready and not downloaded yet, rather than starting another
    startPatientDataExport: build.mutation<PatientDataExport, { timezone: string }>({
      query: (body) => ({ url: '/patient/data-export', method: 'POST', body }),
      transformResponse: (response: ApiResponse<PatientDataExport>) => response.data,
    }),
    getPatientDataExport: build.query<PatientDataExport, string>({
      query: (id) => `/patient/data-export/${id}`,
      transformResponse: (response: ApiResponse<PatientDataExport>) => response.data,
      // Always ask the server: the status changes while the job runs
      keepUnusedDataFor: 0,
    }),
  }),
});
