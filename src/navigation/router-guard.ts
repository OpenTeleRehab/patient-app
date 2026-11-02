import { router } from 'expo-router';

const REPEAT_WINDOW_MS = 600;

let last: { key: string; at: number } | undefined;

function isRepeat(key: string) {
  const now = Date.now();

  if (last && last.key === key && now - last.at < REPEAT_WINDOW_MS) {
    return true;
  }

  last = { key, at: now };
  return false;
}

type GuardedMethod = 'push' | 'navigate' | 'back';

// Drops the very same push / navigate / back repeated within REPEAT_WINDOW_MS (a double tap); any other navigation
// goes through. Imported first by the root layout.
// Expo Router assigns its real methods onto `router` when the navigation mounts, which replaced a plain wrapper, so
// each method is a property whose setter keeps what it assigns and whose getter returns the guard.
function guard(name: GuardedMethod) {
  let current = router[name] as (...args: unknown[]) => void;
  const guarded = (...args: unknown[]) => {
    const key = name === 'back' ? 'back' : `${name}:${JSON.stringify(args[0])}`;

    if (!isRepeat(key)) {
      current(...args);
    }
  };

  Object.defineProperty(router, name, {
    configurable: true,
    enumerable: true,
    get: () => guarded,
    set: (method: (...args: unknown[]) => void) => {
      current = method;
    },
  });
}

guard('push');
guard('navigate');
guard('back');
