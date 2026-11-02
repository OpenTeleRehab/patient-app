import type { Question } from '@/types/activity';

export type SurveyQuestion = Question & { mandatory?: boolean | number };

// Only the fields the app reads; the backend sends more
export type Survey = {
  id: number;
  role?: string;
  include_at_the_start?: boolean | number;
  include_at_the_end?: boolean | number;
  frequency?: string | null;
  // When the user last skipped it (ISO, UTC), from the published list (for a start / end survey, this plan and phase)
  skipped_at?: string | null;
  start_date?: string;
  end_date?: string;
  questionnaire_id: number;
  questionnaire: {
    id: number;
    title: string;
    description?: string | null;
    questions: SurveyQuestion[];
  } | null;
};

export type SurveyPhase = 'start' | 'end';

// Patients send their profile and plan so the server picks the matching surveys; health workers only `lang`
export type PublishedSurveysArgs = {
  lang: number | string;
  // Organisation sub-domain from the phone lookup
  organization?: string | null;
  location?: string | null;
  gender?: string | null;
  treatment_plan_id?: number;
  survey_phase?: SurveyPhase | '';
};

export type SurveySkip = {
  survey_id: number;
  user_id: number;
  survey_phase?: SurveyPhase | '';
  treatment_plan_id?: number;
};

export type SurveySubmission = SurveySkip & {
  // JSON-encoded `{question_id, answer}[]`: the backend `json_decode`s it
  answers: string;
};
