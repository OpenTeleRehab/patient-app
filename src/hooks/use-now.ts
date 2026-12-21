import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

// A longer setTimeout delay (about 24.8 days) fires at once
const MAX_TIMEOUT = 2 ** 31 - 1;

// The current time, renewed when the next of `times` (ms) passes and on each return to the app, so what depends on
// the clock (an appointment that has started) changes on a screen left open. JS timers are paused in the background,
// hence the return.
export function useNow(times: readonly number[]) {
  const [now, setNow] = useState(() => new Date());
  const next = times.reduce<number | undefined>(
    (earliest, time) => (time > now.getTime() && (earliest === undefined || time < earliest) ? time : earliest),
    undefined,
  );

  useEffect(() => {
    if (next === undefined) {
      return;
    }

    // Also on `now`: a timer cut short by the cap, or fired a little early, schedules the rest
    const timer = setTimeout(() => setNow(new Date()), Math.min(Math.max(next - Date.now(), 0), MAX_TIMEOUT));

    return () => clearTimeout(timer);
  }, [next, now]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNow(new Date());
      }
    });

    return () => subscription.remove();
  }, []);

  return now;
}
