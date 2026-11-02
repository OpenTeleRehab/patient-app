import { persistor } from '@/store';

// Resolves once the saved state is back in the store. Launched headless for a push (app closed), the store starts
// empty: reading it before shows nothing, and a change made before is overwritten when the saved state loads.
export const waitForRehydration = () =>
  new Promise<void>((resolve) => {
    if (persistor.getState().bootstrapped) {
      resolve();
      return;
    }

    const unsubscribe = persistor.subscribe(() => {
      if (persistor.getState().bootstrapped) {
        unsubscribe();
        resolve();
      }
    });
  });
