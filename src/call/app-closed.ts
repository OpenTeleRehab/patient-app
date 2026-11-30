import { addAppClosedListener, stopCallService } from '@/modules/call-service';
import { store } from '@/store';
import { endCall } from '@/store/call-thunks';

// Android: the app swiped away from the recent apps during a call. The call's foreground service keeps the process
// (and the call in the store) going, so the other side was never told it ended and every later call was answered
// busy. The call is ended (the other side told) before the service stops; the service stops itself after a few
// seconds if this can't run.
export function registerAppClosedHandler() {
  addAppClosedListener(() => {
    store
      .dispatch(endCall())
      .catch(() => undefined)
      .finally(stopCallService);
  });
}
