import type { OutputFiles } from '../../process/openOutputFiles';

/** How often the length of the files is looked at while git runs. */
const LOOK_MS = 100;
/** The same for a program that a hook left behind, which can run for days. */
const LOOK_AFTER_MS = 1_000;

/** What a call has said when git has ended. */
export interface SaidUntilEnd {
  /** For a program. It can begin within a line where the file was emptied. */
  readonly stdout: Uint8Array;
  /** The last whole lines of the same, for the user: half of a line can hold half of a password. */
  readonly stdoutLines: string;
  readonly stderr: string;
}

/**
 * Keeps the output files of a call short until nothing writes into them any more, then closes them.
 * @param isAlive - Tells whether git or a program that it started still runs.
 * @returns `end`, for when git has ended: it gives what was said until then.
 */
export function followOutput(
  { stderr, stdout }: OutputFiles,
  isAlive: () => boolean,
): { end(): SaidUntilEnd } {
  const files = [stdout, stderr];
  const trim = () => files.forEach((file) => file.trim());
  const looking = setInterval(trim, LOOK_MS);
  return {
    end: () => {
      clearInterval(looking);
      const said = {
        ...{ stdout: stdout.read(), stdoutLines: stdout.lastLines() },
        stderr: stderr.lastLines(),
      };
      if (!isAlive()) {
        files.forEach((file) => file.close());
        return said;
      }
      const after = setInterval(() => {
        if (isAlive()) {
          trim();
          return;
        }
        clearInterval(after);
        files.forEach((file) => file.close());
      }, LOOK_AFTER_MS);
      // A program that was left behind is no reason for this process to stay.
      after.unref();
      return said;
    },
  };
}
