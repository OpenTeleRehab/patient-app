import type { TreatmentPlan } from '@/types/activity';
import type { Survey, SurveyPhase } from '@/types/survey';

const DAY = 24 * 60 * 60 * 1000;

// Plan dates (DD/MM/YYYY) are read as midnight UTC, matching when surveys were due before the update
export function parseUtcDate(value?: string | null) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value ?? '');

  if (!match) {
    return undefined;
  }

  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCDate() === day && date.getUTCMonth() === month - 1 ? date : undefined;
}

// Compared in UTC days
export function surveyPhase(plan: TreatmentPlan | null, now = new Date()): SurveyPhase | '' {
  if (!plan?.id) {
    return '';
  }

  const end = parseUtcDate(plan.end_date);
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  // An invalid end date counts as reached, matching moment's `isBefore`, which is false for an invalid date
  return end && todayUtc < end.getTime() ? 'start' : 'end';
}

export function isSurveyDue(
  survey: Survey,
  plan: TreatmentPlan | null,
  lastShownAt: string | null | undefined,
  now = new Date(),
) {
  if (!survey.questionnaire?.questions.length) {
    return false;
  }

  if (survey.include_at_the_start || survey.include_at_the_end) {
    const start = parseUtcDate(plan?.start_date);
    const end = parseUtcDate(plan?.end_date);

    if (!plan?.id || !start || !end) {
      return false;
    }

    const waitsForStart = !!survey.include_at_the_start && now < start;
    const waitsForEnd = !!survey.include_at_the_end && now < end;

    if (waitsForStart && waitsForEnd) {
      return false;
    }
  }

  if (lastShownAt) {
    const lastTime = new Date(lastShownAt).getTime();

    if (Number.isNaN(lastTime)) {
      return false;
    }

    const frequency = survey.frequency === 'daily' ? DAY : 7 * DAY;

    if (now.getTime() - lastTime < frequency) {
      return false;
    }
  }

  return true;
}

// What the server keeps one answer per, and so what the frequency counts per: a start / end survey is answered once
// per treatment plan and phase, any other once (admin-service `SurveyController::submit`). Being shown the start
// phase mustn't hold back the end phase.
export const surveyKey = (survey: Survey, planId: number | undefined, phase: SurveyPhase | '') =>
  survey.include_at_the_start || survey.include_at_the_end ? `${survey.id}:${planId ?? ''}:${phase}` : `${survey.id}`;

// Times saved before they were kept per phase are by survey id: they still count, for whichever phase, until their
// frequency has passed
export const savedShownAt = (
  survey: Survey,
  saved: Record<string, string>,
  planId: number | undefined,
  phase: SurveyPhase | '',
): string | undefined => saved[surveyKey(survey, planId, phase)] ?? saved[survey.id];

// The later of when it was last shown on this device and when the server says it was skipped: the device's record is
// lost on a reinstall and doesn't reach another device, so a skipped survey would be asked again at once
export function latestShownAt(local: string | null | undefined, skippedAt: string | null | undefined) {
  const time = (value: string | null | undefined) => (value ? new Date(value).getTime() : Number.NaN);

  if (Number.isNaN(time(skippedAt))) {
    return local;
  }

  return Number.isNaN(time(local)) || time(skippedAt) > time(local) ? skippedAt : local;
}

// Only the first survey not answered or skipped yet is considered, even if a later one is due
export const nextSurvey = (surveys: Survey[] | undefined, isDone: (survey: Survey) => boolean) =>
  surveys?.find((item) => !isDone(item));

export const hasMandatoryQuestion = (survey: Survey) =>
  !!survey.questionnaire?.questions.some((question) => question.mandatory);
