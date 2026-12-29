import type {
  WriteEnd,
  WriteStep,
  WriteStops,
} from '#core/tools/git/types/gitWriter';
import { redactSecrets } from '../../mask/redactSecrets';
import { createErrorText } from '../../process/createErrorText';
import { openOutputFiles } from '../../process/openOutputFiles';
import { startGit, type GitProcessRequest } from '../../process/startGit';
import { followOutput } from './followOutput';

/** Gives the last whole lines of an output that was never cut. */
const lastLinesOf = (output: Uint8Array): string => {
  const kept = createErrorText('last');
  kept.add(Buffer.from(output));
  return kept.text();
};

/**
 * Runs one write to its end.
 * @param step - A local step does not hear `stops.cancel`: git stopped in a merge leaves its
 *   changes without the note that a merge runs, and then refuses to abort it. It also goes on when this process
 *   is gone, because its output is a file. What a remote says can hold a token, and stays in memory.
 */
export async function runWrite(
  request: Omit<
    GitProcessRequest,
    'signal' | 'isWrite' | 'stopOrder' | 'output'
  >,
  step: WriteStep,
  { cancel, force }: WriteStops = {},
): Promise<WriteEnd> {
  const isLocal = step === 'local';
  const heard = [force, isLocal ? undefined : cancel];
  const signal = AbortSignal.any(heard.filter((one) => one !== undefined));
  if (signal.aborted) {
    // Windows needs a while to find what it has to end, and a short call would be done by then.
    return { kind: force?.aborted === true ? 'forced' : 'cancelled', text: '' };
  }
  const files = isLocal ? openOutputFiles() : undefined;
  const output = files && { stdout: files.stdout.fd, stderr: files.stderr.fd };
  const git = startGit({
    ...{ ...request, signal, isWrite: true, output },
    // What it changes has to end in order; what talks to a remote leaves each reference at its old or its new commit.
    stopOrder: isLocal ? 'startedFirst' : 'allUntilGone',
  });
  const chunks: Uint8Array[] = [];
  git.stdout.on('data', (chunk: Uint8Array) => chunks.push(chunk));
  const following = files && followOutput(files, git.isAlive);
  const end = await git.ended;
  const said = following?.end() ?? {
    ...{ stdout: Buffer.concat(chunks), stdoutLines: undefined },
    stderr: end.stderr,
  };
  if (end.spawnErrorCode !== undefined) {
    return { kind: 'not-started', code: end.spawnErrorCode };
  }
  const text = redactSecrets(said.stderr);
  const { cancelled, exitCode } = end;
  // It may have been done before the signal came.
  if (cancelled && exitCode !== 0) {
    return { kind: force?.aborted === true ? 'forced' : 'cancelled', text };
  }
  if (exitCode === null) {
    return { kind: 'killed', text };
  }
  const { stdout, stdoutLines } = said;
  const isSilent = isLocal && exitCode !== 0 && text.trim() === '';
  return {
    ...{ kind: 'exited', exitCode, stdout, text },
    ...(isSilent && {
      said: redactSecrets(stdoutLines ?? lastLinesOf(stdout)),
    }),
  };
}
