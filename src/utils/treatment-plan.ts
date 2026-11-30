import type { TreatmentActivity } from '@/types/activity';

// What identifies a plan entry (its route `id`, list key): a goal is its goal id with the date. A rated goal is a plan
// row of its own on the server, so it may come with that row's `id`, which the goal screen can't find it by.
export const activityEntryId = (activity: TreatmentActivity) =>
  activity.type === 'goal' ? activity.activity_id : (activity.id ?? activity.activity_id);
