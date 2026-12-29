import { createGitRunner, type GitRunner } from '#core/tools/git';
import { isolatedEnvironment } from './isolatedEnvironment';

/** A real runner with the machine's git configuration switched off. */
export function testRunner(): GitRunner {
  return createGitRunner({
    environment: isolatedEnvironment(),
    processorCount: 2,
  });
}

/**
 * Wraps a runner and records each `run` and `stream` call as its working folder
 * followed by its arguments, so a test can count the git processes a module starts.
 * @param runner - The runner that does the work; defaults to {@link testRunner}.
 * @returns It with the calls, and how many of them have not ended.
 */
export function countingRunner(runner: GitRunner = testRunner()): {
  runner: GitRunner;
  calls: string[][];
  running: () => number;
} {
  const calls: string[][] = [];
  let running = 0;
  return {
    calls,
    running: () => running,
    runner: {
      ...runner,
      run: (wt, args, options) => {
        calls.push([wt.root, ...args]);
        running += 1;
        return runner.run(wt, args, options).finally(() => (running -= 1));
      },
      stream: async function* (wt, args, options) {
        calls.push([wt.root, ...args]);
        running += 1;
        try {
          yield* runner.stream(wt, args, options);
        } finally {
          running -= 1;
        }
      },
    },
  };
}
