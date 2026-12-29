import type { GitRunner } from '#core/tools/git';

/**
 * Wraps a runner so `hook` runs before each blame call, whether the call collects its
 * output (`run`) or streams it (`stream`); a test changes files during a blame this way.
 * @param inner - The runner that does the work.
 * @param hook - Runs before git starts, with the blame's arguments.
 */
export function beforeBlame(
  inner: GitRunner,
  hook: (args: readonly string[]) => void,
): GitRunner {
  return {
    ...inner,
    run: (wt, args, options) => {
      if (args[0] === 'blame') {
        hook(args);
      }
      return inner.run(wt, args, options);
    },
    stream: (wt, args, options) => {
      if (args[0] === 'blame') {
        hook(args);
      }
      return inner.stream(wt, args, options);
    },
  };
}
