import type {
  InterviewAnswerInput,
  ScreeningQuestion,
  ScreeningQuestionLogic,
  ScreeningSection,
  ScreeningSectionAction,
} from '@/types/screening-questionnaire';

// By question id: option ids for radio and checkbox, text for open questions, a number for ratings
export type ScreeningAnswers = Record<number, unknown>;

type InterviewQuestion = ScreeningQuestion & { section_id: number; section_title: string };

export const flattenSections = (sections: ScreeningSection[]): InterviewQuestion[] =>
  sections.flatMap((section) =>
    section.questions.map((question) => ({ ...question, section_id: section.id, section_title: section.title })),
  );

const hasAnswer = (value: unknown) =>
  Array.isArray(value) ? value.length > 0 : value !== null && value !== undefined && value !== '';

// Ratings count only once moved: their default (withRatingDefaults) isn't in the answers given
export const hasAnyAnswer = (answers: ScreeningAnswers) => Object.values(answers).some(hasAnswer);

function evaluateLogic(logic: ScreeningQuestionLogic, value: unknown) {
  switch (logic.condition_rule) {
    case 'equal':
      return Array.isArray(value) ? value.includes(logic.target_option_id) : value === logic.target_option_value;
    case 'not_equal':
      return Array.isArray(value) ? !value.includes(logic.target_option_id) : value !== logic.target_option_value;
    case 'was_answered':
      return hasAnswer(value);
    case 'was_not_answered':
      return !hasAnswer(value);
    default:
      return false;
  }
}

export const isQuestionVisible = (question: ScreeningQuestion, answers: ScreeningAnswers) =>
  !question.logics?.length || question.logics.every((logic) => evaluateLogic(logic, answers[logic.target_question_id]));

// Returns a translation key with its options, or undefined when the answer is fine
export function questionError(
  question: ScreeningQuestion,
  value: unknown,
): { key: string; options?: Record<string, unknown> } | undefined {
  if (question.question_type === 'note') {
    return undefined;
  }

  if (question.mandatory && !hasAnswer(value)) {
    return { key: 'error.message.required' };
  }

  const threshold = question.options?.[0]?.threshold;

  if (question.question_type === 'open-number' && threshold && hasAnswer(value) && Number(value) > threshold) {
    return { key: 'error.message.max_number', options: { number: threshold } };
  }

  return undefined;
}

// Also what's sent for a question left unanswered; a rating starts at its minimum, so it's answered as shown
export const emptyAnswer = (question: ScreeningQuestion): unknown =>
  question.question_type === 'radio' || question.question_type === 'checkbox'
    ? []
    : question.question_type === 'rating'
      ? (question.options?.[0]?.min ?? 0)
      : '';

// The answers with each rating's default, so display rules see the value that's shown and sent
export const withRatingDefaults = (questions: ScreeningQuestion[], answers: ScreeningAnswers): ScreeningAnswers => ({
  ...Object.fromEntries(
    questions.filter((question) => question.question_type === 'rating').map((q) => [q.id, emptyAnswer(q)]),
  ),
  ...answers,
});

export const toAnswerMap = (answers: InterviewAnswerInput[]): ScreeningAnswers =>
  Object.fromEntries(answers.map((item) => [item.question_id, item.answer]));

export function sectionScore(section: ScreeningSection, answers: InterviewAnswerInput[]) {
  let total = 0;

  for (const question of section.questions) {
    const answer = answers.find((item) => item.question_id === question.id)?.answer;

    if (answer === undefined) {
      continue;
    }

    switch (question.question_type) {
      case 'radio':
      case 'checkbox':
        for (const optionId of Array.isArray(answer) ? answer : []) {
          total += question.options?.find((option) => option.id === optionId)?.option_point ?? 0;
        }

        break;
      case 'open-number': {
        const point = question.options?.[0]?.option_point;

        if (point && answer) {
          total += Number(point);
        }

        break;
      }

      case 'rating':
        if (typeof answer === 'number') {
          total += answer;
        }

        break;
    }
  }

  return total;
}

// The same maximum as the therapist portal, which shows this score too: every question counts, also ones skipped by
// the display rules
export const sectionMaxScore = (section: ScreeningSection) =>
  section.questions.reduce((total, question) => {
    const points = (question.options ?? []).map((option) => option.option_point ?? 0);

    switch (question.question_type) {
      case 'radio':
        return total + (points.length > 0 ? Math.max(...points) : 0);
      case 'checkbox':
        return total + points.reduce((sum, point) => sum + Math.max(point, 0), 0);
      case 'open-number':
        return total + (points[0] ?? 0);
      case 'rating':
        return total + (question.options?.[0]?.max ?? 0);
      default:
        return total;
    }
  }, 0);

export const scoreAction = (score: number, actions: ScreeningSectionAction[] = []) =>
  actions.find((action) => score >= action.from && score <= action.to)?.action_text ?? null;

// The server stores answers as a JSON string; queued ones are the array itself
export function parseAnswers(answers: string | InterviewAnswerInput[]): InterviewAnswerInput[] {
  if (Array.isArray(answers)) {
    return answers;
  }

  try {
    const parsed: unknown = JSON.parse(answers);

    return Array.isArray(parsed) ? (parsed as InterviewAnswerInput[]) : [];
  } catch {
    return [];
  }
}
