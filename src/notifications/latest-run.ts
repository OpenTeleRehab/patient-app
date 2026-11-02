// Runs `task` one call at a time. A call made while one runs waits, and replaces any call already waiting, so the
// last input is always the one applied last (two overlapping rebuilds of scheduled notifications interleaved, and the
// older one could bring back what the newer one had cancelled).
export function latestRun<T>(task: (input: T) => Promise<void>) {
  let running: Promise<void> | undefined;
  let waiting: { input: T } | undefined;

  const drain = async () => {
    while (waiting) {
      const { input } = waiting;

      waiting = undefined;
      try {
        await task(input);
      } catch {
        // The task reports its own errors; a failure mustn't block the next run
      }
    }

    running = undefined;
  };

  return (input: T) => {
    waiting = { input };
    running ??= drain();
    return running;
  };
}
