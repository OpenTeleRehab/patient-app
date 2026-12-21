import type { Href } from 'expo-router';

import type { ActivityType } from '@/types/activity';

// So no call site hard-codes a path (an ESLint rule in eslint.config.js flags one); typedRoutes checks the
// functions' `Href`s against src/app.

const activityPathnames = {
  exercise: '/activities/exercise/[id]',
  material: '/activities/material/[id]',
  questionnaire: '/activities/questionnaire/[id]',
  goal: '/activities/goal/[id]',
} as const satisfies Record<ActivityType, Href>;

type Id = number | string;

export const routes = {
  register: '/register',
  login: '/login',
  verifyPhone: '/verify-phone',
  termsOfService: '/terms-of-service',
  termsOfServiceDetail: '/terms-of-service-detail',
  privacyPolicyDetail: '/privacy-policy-detail',
  setupPin: '/setup-pin',
  forgotPassword: (email: string): Href => ({ pathname: '/forgot-password', params: { email } }),

  home: '/',
  chatRoom: (roomId: string): Href => ({ pathname: '/chat/[roomId]', params: { roomId } }),
  profile: '/profile',
  profileEdit: '/profile/edit',
  confirmPin: '/profile/confirm-pin',
  changePin: '/profile/change-pin',
  changePassword: '/profile/change-password',
  faq: '/faq',
  termsAndConditions: '/terms-and-conditions',
  privacyPolicy: '/privacy-policy',
  about: '/about',
  help: '/help',

  activities: '/activities',
  appointments: '/appointments',
  appointmentRequest: '/appointments/request',
  achievements: '/achievements',
  appointment: (id: Id): Href => ({ pathname: '/appointments/[id]', params: { id } }),
  appointmentEdit: (id: Id): Href => ({ pathname: '/appointments/request', params: { id } }),
  // A goal entry has no id of its own: it's the goal id and the `date`; `number` is the card's place ("Activity 2")
  activity: (type: ActivityType, params: { id: Id; date?: string; number?: Id }): Href => ({
    pathname: activityPathnames[type],
    params,
  }),
  completeExercise: (id: Id, number: string): Href => ({
    pathname: '/activities/complete-exercise/[id]',
    params: { id, number },
  }),

  patients: '/patients',
  patientNew: '/patients/new',
  phcAppointments: '/phc-appointments',
  transfers: '/transfers',
  phcAppointmentNew: '/phc-appointments/form',
  phcAppointmentForm: (params: { kind: 'patient' | 'worker'; id: Id }): Href => ({
    pathname: '/phc-appointments/form',
    params,
  }),
  patient: (patientId: Id): Href => ({ pathname: '/patients/[patientId]', params: { patientId } }),
  patientEdit: (patientId: Id): Href => ({ pathname: '/patients/[patientId]/edit', params: { patientId } }),
  patientReferral: (patientId: Id): Href => ({ pathname: '/patients/[patientId]/referral', params: { patientId } }),
  patientTransfer: (patientId: Id): Href => ({ pathname: '/patients/[patientId]/transfer', params: { patientId } }),
  patientInterviews: (patientId: Id): Href => ({
    pathname: '/patients/[patientId]/interviews',
    params: { patientId },
  }),
  interviewNew: (patientId: Id, screeningQuestionnaireId: Id): Href => ({
    pathname: '/patients/[patientId]/interviews/new',
    params: { patientId, screeningQuestionnaireId },
  }),
  interviewHistory: (patientId: Id, questionnaireId: Id): Href => ({
    pathname: '/patients/[patientId]/interviews/history/[questionnaireId]',
    params: { patientId, questionnaireId },
  }),
  // The answers go as JSON (the detail screen reads them back)
  interviewDetail: (patientId: Id, questionnaireId: Id, answers: unknown): Href => ({
    pathname: '/patients/[patientId]/interviews/detail',
    params: { patientId, questionnaireId, answers: JSON.stringify(answers) },
  }),
} as const satisfies Record<string, Href | ((...args: never[]) => Href)>;
