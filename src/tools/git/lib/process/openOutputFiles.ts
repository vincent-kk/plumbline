import { createOutputFile, type OutputFile } from './createOutputFile';

/** The two files of one call. */
export type OutputFiles = Readonly<Record<'stdout' | 'stderr', OutputFile>>;

/**
 * Makes the files for a call that must go on when this process is gone: with a pipe that nobody reads git ends as soon
 * as it writes, and on Windows a hook is cut short while git commits all the same.
 * @returns Nothing where a file without a name cannot be had, as when the temporary folder cannot be
 *   written or is full. The call then has pipes.
 */
export function openOutputFiles(): OutputFiles | undefined {
  let stdout: OutputFile | undefined;
  try {
    stdout = createOutputFile();
    return { stdout, stderr: createOutputFile() };
  } catch {
    stdout?.close();
    return undefined;
  }
}
