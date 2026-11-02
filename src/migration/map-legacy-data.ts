import type { LegacyData } from '@/migration/legacy-data';
import type { LegacyRestoredState } from '@/store/legacy-restore';
import type { UserType } from '@/store/session-slice';

type MappedLegacyData = {
  restored: LegacyRestoredState;
  credentials: { pin?: string; password?: string };
};

const asArray = <T>(value: unknown): T[] | undefined => (Array.isArray(value) ? (value as T[]) : undefined);

// Queued work is sent only by its owner (src/store/queue-owner.ts). Legacy queues have no owner: they're taken to be
// the saved profile's, the account signed in last. Entries that aren't objects can't be sent, and spreading one
// would turn it into a bare `{ owner_id }`.
const ownedBy = <T>(value: unknown, ownerId: number | undefined): T[] | undefined =>
  asArray<unknown>(value)
    ?.filter((item): item is object => !!item && typeof item === 'object' && !Array.isArray(item))
    .map((item) => (ownerId != null ? { ...item, owner_id: ownerId } : item) as T);

const isEmptyObject = (value: unknown) =>
  !value || (typeof value === 'object' && Object.keys(value as object).length === 0);

// Legacy data saved 'health_worker' for the role chosen at registration
const toUserType = (registerAs: string | undefined): UserType | null => {
  if (registerAs === 'patient') {
    return 'patient';
  }

  if (registerAs === 'health_worker' || registerAs === 'phc_worker') {
    return 'phc_worker';
  }

  return null;
};

// Old slice state → partial new slice state (merged over the current state), plus the secrets for secure storage.
// Only data that's needed offline or saves a re-registration is carried over; the rest is refetched.
export function mapLegacyData({ state, authInfo, languageId, isTreatmentPlanOutdated }: LegacyData): MappedLegacyData {
  const restored: LegacyRestoredState = {};
  const { user, phone, translation } = state;
  const profileId = (user?.profile as { id?: unknown } | undefined)?.id;
  const ownerId = typeof profileId === 'number' ? profileId : undefined;

  // Installs from before health workers could register saved no role; a phone and a PIN can only be a patient's.
  // Without this they'd open on Register after the update, as if signed out for good.
  const registerAs = toUserType(user?.registerAs) ?? (user?.phone && user?.pin ? 'patient' : null);

  if (registerAs) {
    restored.account = {
      registerAs,
      phone: user?.phone || authInfo?.phone || null,
      dialCode: user?.dial_code || null,
      countryCode: user?.countryCode || authInfo?.country || null,
      email: user?.email || null,
    };
  }

  if (user?.profile && !isEmptyObject(user.profile)) {
    restored.user = { profile: user.profile as NonNullable<LegacyRestoredState['user']>['profile'] };
  }

  if (phone) {
    restored.phone = {
      patientApiUrl: phone.apiBaseURL || null,
      therapistApiUrl: phone.therapistApiBaseURL || null,
      adminApiUrl: phone.adminApiBaseURL || null,
      chatApiUrl: phone.chatBaseURL || null,
      chatWebsocketUrl: phone.chatWebsocketURL || null,
      phoneNumber: phone.phoneNumber ?? null,
      clinicId: phone.clinicId ?? null,
      organization: phone.organization ?? null,
    };
  }

  const translationLanguageId = Number(translation?.language ?? languageId);

  restored.translation = {
    ...(Number.isFinite(translationLanguageId) && translationLanguageId > 0 && { languageId: translationLanguageId }),
    ...(translation?.messages && !isEmptyObject(translation.messages) && { messages: translation.messages }),
  };

  if (typeof state.appSettings?.skipVersion === 'number') {
    restored.appUpdate = { skippedBuildNumber: state.appSettings.skipVersion };
  }

  // The previous app kept when each survey was last shown in AsyncStorage, for whoever was signed in (read from there
  // by `SurveyHost`, for this account only)
  if (ownerId != null) {
    restored.survey = { legacyOwnerId: ownerId };
  }

  const { activity } = state;

  restored.activity = {
    isTreatmentPlanOutdated,
    ...(activity?.treatmentPlan &&
      !isEmptyObject(activity.treatmentPlan) && {
        treatmentPlan: activity.treatmentPlan as NonNullable<LegacyRestoredState['activity']>['treatmentPlan'],
      }),
    ...(asArray(activity?.offlineActivities) && { offlineActivities: ownedBy(activity?.offlineActivities, ownerId) }),
    ...(asArray(activity?.offlineQuestionnaireAnswers) && {
      offlineQuestionnaireAnswers: ownedBy(activity?.offlineQuestionnaireAnswers, ownerId),
    }),
    ...(asArray(activity?.offlineGoals) && { offlineGoals: ownedBy(activity?.offlineGoals, ownerId) }),
  };

  if (asArray(state.appointment?.appointments)) {
    restored.appointment = { upcomingAppointments: asArray(state.appointment?.appointments) };
  }

  const { patient, screeningQuestionnaire: screening, province, clinic } = state;

  restored.patient = {
    ...(asArray(patient?.patientsForPhcWorker) && { patients: asArray(patient?.patientsForPhcWorker) }),
    ...(asArray(patient?.offlineRemovePendingSupplementary) && {
      // Legacy queue held transfer ids
      offlineRemovePendingSupplementary: asArray<unknown>(patient?.offlineRemovePendingSupplementary)
        ?.filter((id): id is number => typeof id === 'number')
        .map((id) => ({ transfer_id: id, ...(ownerId != null && { owner_id: ownerId }) })),
    }),
  };

  restored.screeningQuestionnaire = {
    ...(asArray(screening?.screeningQuestionnaireList) && {
      questionnaires: asArray(screening?.screeningQuestionnaireList),
    }),
    ...(screening?.screeningQuestionnaireHistoryByUser && {
      historyByKey: screening.screeningQuestionnaireHistoryByUser as NonNullable<
        LegacyRestoredState['screeningQuestionnaire']
      >['historyByKey'],
    }),
    ...(asArray(screening?.offlineInterviews) && { offlineInterviews: ownedBy(screening?.offlineInterviews, ownerId) }),
  };

  // Reference lists the health worker forms read offline
  restored.country = {
    ...(asArray(state.country?.countries) && { countries: asArray(state.country?.countries) }),
    ...(asArray(state.country?.definedCountries) && { definedCountries: asArray(state.country?.definedCountries) }),
  };

  restored.language = { ...(asArray(state.language?.languages) && { languages: asArray(state.language?.languages) }) };
  restored.transfer = { ...(asArray(state.transfer?.transfers) && { transfers: asArray(state.transfer?.transfers) }) };
  restored.region = { ...(asArray(state.region?.regions) && { regions: asArray(state.region?.regions) }) };
  restored.profession = {
    ...(asArray(state.profession?.professions) && { professions: asArray(state.profession?.professions) }),
  };

  restored.assistiveTechnology = {
    ...(asArray(state.assistiveTechnology?.assistiveTechnologies) && {
      assistiveTechnologies: asArray(state.assistiveTechnology?.assistiveTechnologies),
    }),
  };

  // Legacy data stored the whole response envelope for provinces-by-user-country
  type Provinces = NonNullable<LegacyRestoredState['province']>['provincesByUserCountry'];
  const provincesByUserCountry =
    asArray<NonNullable<Provinces>[number]>(province?.provincesByUserCountry) ??
    asArray<NonNullable<Provinces>[number]>((province?.provincesByUserCountry as { data?: unknown } | undefined)?.data);

  restored.province = {
    ...(asArray(province?.provinces) && { provinces: asArray(province?.provinces) }),
    ...(provincesByUserCountry && { provincesByUserCountry }),
  };

  restored.clinic = {
    ...(asArray(clinic?.clinicList) && { clinics: asArray(clinic?.clinicList) }),
    ...(!isEmptyObject(clinic?.clinic)
      ? { clinic: clinic?.clinic as NonNullable<LegacyRestoredState['clinic']>['clinic'] }
      : {}),
  };

  restored.phcService = {
    ...(asArray(state.phcService?.phcServices) && { phcServices: asArray(state.phcService?.phcServices) }),
    ...(asArray(state.phcService?.phcWorkers) && { phcWorkers: asArray(state.phcService?.phcWorkers) }),
  };

  restored.therapist = {
    ...(asArray(state.therapist?.therapists) && { therapists: asArray(state.therapist?.therapists) }),
    ...(asArray(state.therapist?.phcWorkers) && { phcWorkers: asArray(state.therapist?.phcWorkers) }),
    ...(asArray(state.therapist?.patientPhcWorkers) && {
      patientPhcWorkers: asArray(state.therapist?.patientPhcWorkers),
    }),
    ...(asArray(state.therapist?.referralTherapists) && {
      referralTherapists: asArray(state.therapist?.referralTherapists),
    }),
  };

  return {
    restored,
    credentials: {
      ...(user?.pin && { pin: String(user.pin) }),
      ...(user?.password && { password: user.password }),
    },
  };
}
