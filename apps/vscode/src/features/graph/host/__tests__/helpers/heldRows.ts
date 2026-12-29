import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import type { GitRunner } from '@plumbline/core/tools/git';

/** A runner whose rows can be made to stop in the middle, as those of a large repository take a while. */
export function heldRows(): {
  readonly runner: GitRunner;
  /** From now on only the first part of the rows comes. */
  hold(): void;
  /** Lets the others come. */
  release(): void;
} {
  const real = testRunner();
  let gate: PromiseWithResolvers<void> | undefined;
  return {
    hold: () => (gate = Promise.withResolvers()),
    release: () => {
      gate?.resolve();
      gate = undefined;
    },
    runner: {
      ...real,
      stream: async function* (wt, args, options) {
        const held = args[0] === 'rev-list' ? gate : undefined;
        if (held === undefined) {
          yield* real.stream(wt, args, options);
          return;
        }
        const chunks: Uint8Array[] = [];
        for await (const chunk of real.stream(wt, args, options)) {
          chunks.push(chunk);
        }
        const all = Buffer.concat(chunks);
        const middle = Math.floor(all.length / 2);
        yield all.subarray(0, middle);
        await held.promise;
        yield all.subarray(middle);
      },
    },
  };
}
