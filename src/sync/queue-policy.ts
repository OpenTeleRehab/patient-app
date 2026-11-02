import { isPermanentRefusal } from '@/errors/api-error-message';
import type { ApiError } from '@/store/api/base-query';

export type Refusal<T> = { item: T; error: ApiError };

// Refusals that can only be about the item sent (conflict, gone, invalid), as opposed to ones that may be about the
// session or account (a 400 or 403 for every request)
const ITEM_REFUSAL_STATUSES = [409, 410, 422];

const statusOf = (error: ApiError) => (error.kind === 'rejected' ? error.status : undefined);

// `notFoundIsItem`: whether a 404 counts as the item's own refusal. A route a deployment renamed answers 404 too,
// indistinguishable from a missing record. Queues that drop what they give up on leave it out (a lone 404 is kept
// until something else goes through), as dropping would lose the work; the patient sync, which only marks the
// patient failed for the health worker to fix, passes it so a patient deleted on the server shows as failed.
export type RefusalPolicy = { notFoundIsItem?: boolean };

const isItemRefusal = (error: ApiError, { notFoundIsItem = false }: RefusalPolicy) => {
  const status = statusOf(error);

  return typeof status === 'number' && (ITEM_REFUSAL_STATUSES.includes(status) || (notFoundIsItem && status === 404));
};

// Of the items a queue had refused for good, the ones to give up on (drop, or mark failed):
// - all of them when some other item went through: the server works for this account, so these are about the items;
// - none when nothing went through and several were refused alike (same status): the session, the account or the
//   server's routes are the likely cause (a 403 for the account, a 404 for an endpoint a deployment renamed), and
//   giving them all up would lose the offline work;
// - otherwise only those refused for themselves (`isItemRefusal`).
export function refusalsToGiveUp<T>(
  refused: Refusal<T>[],
  hasSentAny: boolean,
  policy: RefusalPolicy = {},
): Refusal<T>[] {
  if (hasSentAny) {
    return refused;
  }

  const isAllAlike = refused.length > 1 && refused.every(({ error }) => statusOf(error) === statusOf(refused[0].error));

  return isAllAlike ? [] : refused.filter(({ error }) => isItemRefusal(error, policy));
}

// Each item sent is reported at once (`onSent`), so a run cut short doesn't send it again. A network error stops the
// run; a server fault or an expired session skips the item; both keep it for the next sync.
export async function sendQueue<T>(
  items: T[],
  send: (items: T[]) => Promise<unknown>,
  onSent: (items: T[]) => void,
  { oneByOne = false }: { oneByOne?: boolean } = {},
): Promise<{ hasSentAny: boolean; givenUp: Refusal<T>[] }> {
  if (!items.length) {
    return { hasSentAny: false, givenUp: [] };
  }

  if (!oneByOne) {
    try {
      await send(items);
      onSent(items);
      return { hasSentAny: true, givenUp: [] };
    } catch (error) {
      // A refused batch may be one bad item: find it by sending them one by one. Otherwise wait for the next sync.
      if (!isPermanentRefusal(error)) {
        return { hasSentAny: false, givenUp: [] };
      }
    }
  }

  const refused: Refusal<T>[] = [];
  let hasSentAny = false;

  for (const item of items) {
    try {
      await send([item]);
      onSent([item]);
      hasSentAny = true;
    } catch (error) {
      if (isPermanentRefusal(error)) {
        refused.push({ item, error });
      } else if ((error as ApiError | undefined)?.kind === 'network') {
        break;
      }
    }
  }

  return { hasSentAny, givenUp: refusalsToGiveUp(refused, hasSentAny) };
}
