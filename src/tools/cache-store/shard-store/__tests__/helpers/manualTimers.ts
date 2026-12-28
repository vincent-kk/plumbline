/** A `defer` for the store that runs tasks only when the test says so. */
export function manualTimers() {
  const tasks: Array<{
    task: () => void;
    delayMs: number;
    cancelled: boolean;
  }> = [];
  return {
    defer: (task: () => void, delayMs: number) => {
      const entry = { task, delayMs, cancelled: false };
      tasks.push(entry);
      return { cancel: () => (entry.cancelled = true) };
    },
    /** Runs every pending task due within `upToMs`, in the order they were deferred. */
    run: (upToMs = 0) => {
      for (const entry of tasks.splice(0).filter((t) => !t.cancelled)) {
        if (entry.delayMs <= upToMs) {
          entry.task();
        } else {
          tasks.push(entry);
        }
      }
    },
    pending: () => tasks.filter((t) => !t.cancelled).map((t) => t.delayMs),
  };
}
