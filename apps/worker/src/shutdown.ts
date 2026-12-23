export type ShutdownController = {
  readonly shouldStop: () => boolean;
  readonly waitForStop: () => Promise<void>;
};

export function createShutdownController(
  signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM"],
): ShutdownController {
  let stop = false;
  let resolveWait: (() => void) | undefined;

  const waitForStop = new Promise<void>((resolve) => {
    resolveWait = resolve;
  });

  const requestStop = (): void => {
    if (stop) {
      return;
    }
    stop = true;
    resolveWait?.();
  };

  for (const signal of signals) {
    process.on(signal, requestStop);
  }

  return {
    shouldStop: () => stop,
    waitForStop: () => waitForStop,
  };
}
