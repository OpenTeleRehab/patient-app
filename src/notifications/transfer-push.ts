import { type AppDispatch, store } from '@/store';
import { transferApi } from '@/store/api/transfer-api';
import { selectHasAccessToken } from '@/store/session-slice';

// `event_type` of therapist-service's push about a transfer or a supplementary invitation: received, accepted or
// declined. The system shows it itself (it has a notification payload).
export const TRANSFER_EVENT = 'transfer';

// The Transfers tab reloads on focus only: a push while it's open, or tapped with it open, wouldn't show otherwise.
// Also updates the tab's badge, read from the saved list. Not during an offline login, whose token isn't the server's.
export function refreshTransfers(dispatch: AppDispatch) {
  if (selectHasAccessToken(store.getState())) {
    dispatch(transferApi.endpoints.getTransfers.initiate(undefined, { subscribe: false, forceRefetch: true }));
  }
}
