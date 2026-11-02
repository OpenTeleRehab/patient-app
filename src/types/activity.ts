// Only the fields the app reads; the backend sends more

export type ActivityType = 'exercise' | 'material' | 'questionnaire' | 'goal';

export type GoalFrequency = 'daily' | 'weekly';

export type TreatmentGoal = {
  id: number;
  title: string;
  frequency: GoalFrequency;
};

// `id` is the treatment plan activity and `activity_id` the library item, whose fields are merged in. A goal still
// to rate for a day has no `id`, and `activity_id` is the goal id.
export type TreatmentActivity = {
  id?: number;
  activity_id: number;
  type: ActivityType;
  // `YYYY-MM-DD`
  date: string;
  week: number;
  day: number;
  title: string;
  completed: boolean | number;
  frequency?: GoalFrequency;
  treatment_plan_id?: number;
  created_by?: number | null;
  pain_level?: number | null;
  completed_sets?: number | null;
  completed_reps?: number | null;
  satisfaction?: number | null;
  submitted_date?: string | null;
  additional_information?: string | null;
  score?: number;
  answers?: unknown[];
  sets?: number;
  reps?: number;
  include_feedback?: boolean;
  get_pain_level?: boolean;
  additional_fields?: { field: string; value: string }[];
  files?: unknown[];
  file?: { id: number; fileName: string; fileType?: string; [key: string]: unknown } | null;
  description?: string;
  questions?: Question[];
};

// `open-number` answers are at most the first answer's `threshold`
export type QuestionType = 'multiple' | 'checkbox' | 'open-number' | 'open-text';

export type QuestionAnswer = {
  id: number;
  description: string;
  threshold?: number | null;
};

export type Question = {
  id: number;
  title: string;
  type: QuestionType;
  file?: { id: number; fileName?: string } | null;
  answers: QuestionAnswer[];
};

export type SubmittedAnswer = {
  question_id: number;
  answer: number | number[] | string | null;
};

export type TreatmentPlan = {
  id: number;
  name: string;
  description?: string | null;
  patient_id: number;
  // `DD/MM/YYYY`
  start_date: string;
  end_date: string;
  status?: string;
  total_of_weeks?: number;
  created_by?: number;
  health_condition_id?: number | null;
  health_condition_group_id?: number | null;
  goals: TreatmentGoal[];
  activities: TreatmentActivity[];
  previewData?: {
    exercises: unknown[];
    materials: unknown[];
    questionnaires: unknown[];
  };
};

export type ActivityCompletion = {
  // Treatment plan activity id
  id: number;
  pain_level?: number | null;
  sets?: number | null;
  reps?: number | null;
  // IANA time zone of the device, e.g. `Asia/Phnom_Penh`
  timezone: string;
};

export type QuestionnaireCompletion = {
  // Treatment plan activity id
  id: number;
  // Answer per question id: an answer id, several (checkbox) or the typed text / number
  answers: Record<string, number | number[] | string | null>;
  timezone: string;
};

export type GoalCompletion = {
  goal_id: number;
  treatment_plan_id: number;
  week: number;
  day: number;
  satisfaction: number;
};

// `owner_id` (see `src/store/queue-owner.ts`) isn't sent to the server
type Queued<T> = T & { owner_id?: number };

export type OfflineActivityCompletion = Queued<ActivityCompletion>;
export type OfflineQuestionnaireCompletion = Queued<QuestionnaireCompletion>;

// A queued goal also keeps `activity_id` (= `goal_id`), which screens match against the plan's goal entries
export type OfflineGoalCompletion = Queued<GoalCompletion & { activity_id: number }>;
