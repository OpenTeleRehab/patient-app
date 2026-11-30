import { store } from '@/store';
import { selectCall } from '@/store/call-slice';

// `CallScreen` stays up 300 ms after a call to release its video, then fades out
const CALL_SCREEN_CLOSE_TIME = 1000;

// iOS presents one modal at a time: a dialog opened over the call screen, or while it fades out, never appears and
// holds up every dialog after it
export function waitForCallScreenClosed() {
  return new Promise<void>((resolve) => {
    if (!selectCall(store.getState())) {
      resolve();
      return;
    }

    const unsubscribe = store.subscribe(() => {
      if (!selectCall(store.getState())) {
        unsubscribe();
        setTimeout(resolve, CALL_SCREEN_CLOSE_TIME);
      }
    });
  });
}
