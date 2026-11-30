import { store } from '@/store';
import { recheckSession } from '@/store/api/session-recovery';
import { waitForRehydration } from '@/store/rehydration';
import { selectSession } from '@/store/session-slice';

// `event_type` of a push saying this account was deactivated or deleted
export const ACCOUNT_DISABLED_EVENT = 'account_disabled';

// Launched in the background for the push (app closed), the store starts empty: read before the saved state is back,
// there'd be no session to check
export async function applyAccountDisabledPush() {
  await waitForRehydration();

  if (selectSession(store.getState())) {
    await recheckSession();
  }
}
