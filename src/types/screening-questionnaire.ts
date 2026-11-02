import type { OfflineStatus } from '@/types/patient';

// Served from the admin API's `/file/{id}`
export type QuestionnaireFile = {
  id: number;
  fileName?: string;
  fileType?: string;
};

export type ScreeningQuestionOption = {
  id: number;
  option_text: string;
  option_point?: number | null;
  threshold?: number | null;
  min?: number | null;
  max?: number | null;
  min_note?: string | null;
  max_note?: string | null;
  file?: QuestionnaireFile | null;
};

export type ScreeningQuestionLogic = {
  id: number;
  question_id: number;
  target_question_id: number;
  target_option_id?: number | null;
  target_option_value?: string | null;
  condition_type: string;
  condition_rule?: string | null;
};

export type ScreeningQuestion = {
  id: number;
  question_text: string;
  question_type: string;
  mandatory?: boolean | number;
  order?: number;
  file?: QuestionnaireFile | null;
  options?: ScreeningQuestionOption[];
  logics?: ScreeningQuestionLogic[];
};

export type ScreeningSectionAction = {
  id: number;
  from: number;
  to: number;
  action_text: string;
};

export type ScreeningSection = {
  id: number;
  title: string;
  description?: string | null;
  questions: ScreeningQuestion[];
  actions?: ScreeningSectionAction[];
};

export type ScreeningQuestionnaire = {
  id: number;
  title: string;
  description?: string | null;
  sections: ScreeningSection[];
  total_question?: number;
  published_date?: string | null;
  status?: string;
};

export type InterviewAnswerInput = {
  question_id: number;
  answer: unknown;
};

export type Interview = {
  id: number;
  user_id: number;
  questionnaire_id: number;
  // JSON-encoded `InterviewAnswerInput[]`
  answers: string;
  point?: number | null;
  created_at: string;
  updated_at?: string;
};

export type InterviewSubmission = {
  questionnaireId: number;
  userId: number;
  answers: InterviewAnswerInput[];
};

// `userId` is a local uuid while the patient was itself created offline and not synced yet
export type OfflineInterview = {
  questionnaire_id: number;
  userId: number | string;
  answers: InterviewAnswerInput[];
  status?: OfflineStatus;
  // See `src/store/queue-owner.ts`; not sent to the server
  owner_id?: number;
  // The server's message for `rejected-create`
  sync_error?: string;
};
