import { createApi } from '@reduxjs/toolkit/query/react';

import { baseQuery } from '@/store/api/base-query';

export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: [
    'Achievement',
    'Appointment',
    'AssistiveTechnology',
    'Clinic',
    'Country',
    'InterviewHistory',
    'Language',
    'Patient',
    'PhcAppointment',
    'PhcService',
    'PhcWorker',
    'Profession',
    'Profile',
    'Province',
    'Region',
    'ScreeningQuestionnaire',
    'StaticPage',
    'Survey',
    'TermsAndPolicy',
    'Therapist',
    'Transfer',
    'TreatmentPlan',
  ],
  endpoints: () => ({}),
});
