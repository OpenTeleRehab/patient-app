import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

// Shorter stays in the background aren't counted: on Android a permission prompt, the image picker or a share sheet
// also sends the app there, and each would reload the plan and appointments and rebuild the reminders
const MIN_BACKGROUND_MS = 30 * 1000;

// Goes up on each return from the background after at least `MIN_BACKGROUND_MS`, for effects that must run again
// then. Not on the inactive step of opening Quick Settings or Control Center, which never reaches the background.
export function useResumeCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let backgroundSince: number | undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundSince ??= Date.now();
      } else if (state === 'active' && backgroundSince !== undefined) {
        const away = Date.now() - backgroundSince;

        backgroundSince = undefined;
        if (away >= MIN_BACKGROUND_MS) {
          setCount((value) => value + 1);
        }
      }
    });

    return () => subscription.remove();
  }, []);

  return count;
}
