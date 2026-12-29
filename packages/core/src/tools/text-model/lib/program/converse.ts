import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Result } from '#core/tools/git';
import { WORDS_MAX } from '../../constants/limits';
import type { ProgramOptions } from '../../types/programOptions';
import type { ModelFailure } from '../../types/textModel';
import { createLines, type Fields } from './createLines';
import { endProgram } from './endProgram';
import { startProgram, type StartedProgram } from './startProgram';

/** What is said to a program and heard of it. */
export interface Conversation {
  say(message: object): void;
  /** Gives the next object that it writes. It never settles once the program has ended. */
  next(): Promise<Fields>;
}

/** Which program is started, and how. */
export interface ProgramCall {
  readonly name: string;
  readonly args: readonly string[];
  /** Tells which variables of the environment it gets. */
  readonly keeps: (variable: string) => boolean;
  /** A text that is too long or too private for an argument: the option that takes its file. */
  readonly file?: { readonly option: string; readonly text: string };
  /** How long the answer may take. */
  readonly waitMs: number;
}

type Answer<T> = Result<T, ModelFailure>;

const failure = (error: ModelFailure) => ({ ok: false, error }) as const;

/** Tries the places of a program one after the other. */
async function startAt(
  { environment, fixedPaths, path: named }: ProgramOptions,
  { keeps, name }: ProgramCall,
  args: readonly string[],
  cwd: string,
): Promise<StartedProgram | undefined> {
  const kept = Object.entries(environment).flatMap(([variable, value]) =>
    value === undefined || !keeps(variable) ? [] : [[variable, value] as const],
  );
  for (const place of named === undefined ? [name, ...fixedPaths] : [named]) {
    const started = await startProgram(
      ...([place, args, cwd, Object.fromEntries(kept)] as const),
    );
    if (started !== undefined) {
      return started;
    }
  }
  return undefined;
}

/** Tells why a program ended before it answered, by the last that it wrote as an error. */
function endOf({ child, errors }: StartedProgram): Promise<Answer<never>> {
  let words = '';
  errors.setEncoding('utf8').on('data', (more: string) => {
    words = (words + more).slice(-WORDS_MAX);
  });
  return new Promise((resolve) =>
    child.once('close', () =>
      resolve(failure({ kind: 'failed', words: words.trim() })),
    ),
  );
}

/**
 * Starts a program in an empty folder, speaks with it and ends it again.
 * @param act - Speaks with it and gives the answer.
 * @returns The answer, at once; the program and the folder are gone a little later. It never rejects.
 */
export async function converse<T>(
  options: ProgramOptions,
  call: ProgramCall,
  signal: AbortSignal,
  act: (conversation: Conversation) => Promise<Answer<T>>,
): Promise<Answer<T>> {
  if (signal.aborted) {
    return failure({ kind: 'cancelled' });
  }
  let folder: string | undefined;
  let started: StartedProgram | undefined;
  let timer: NodeJS.Timeout | undefined;
  const stopped = Promise.withResolvers<Answer<never>>();
  const cancel = () => stopped.resolve(failure({ kind: 'cancelled' }));
  signal.addEventListener('abort', cancel, { once: true });
  try {
    folder = await fs.mkdtemp(path.join(os.tmpdir(), 'plumbline-model-'));
    const cwd = path.join(folder, 'empty');
    await fs.mkdir(cwd);
    const args = [...call.args];
    if (call.file !== undefined) {
      const file = path.join(folder, 'instructions');
      await fs.writeFile(file, call.file.text, { mode: 0o600 });
      args.push(call.file.option, file);
    }
    started = await startAt(options, call, args, cwd);
    if (started === undefined) {
      return failure({ kind: 'not-found' });
    }
    const { input, output } = started;
    // A program that ends before it has read all closes the pipe; how it ended tells the rest.
    input.on('error', () => undefined);
    timer = setTimeout(
      () => stopped.resolve(failure({ kind: 'no-answer' })),
      options.waitMs ?? call.waitMs,
    );
    const next = createLines(output, () =>
      stopped.resolve(failure({ kind: 'failed', words: '' })),
    );
    const say = (message: object) =>
      void input.write(`${JSON.stringify(message)}\n`);
    return await Promise.race([
      stopped.promise,
      act({ next, say }),
      endOf(started),
    ]);
  } catch {
    return failure({ kind: 'failed', words: '' });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
    void leave(started, folder);
  }
}

/** Ends the program and then removes its folder, which it may still use. */
async function leave(
  started: StartedProgram | undefined,
  folder: string | undefined,
): Promise<void> {
  if (started !== undefined) {
    await endProgram(started.child);
  }
  if (folder !== undefined) {
    // What stays is an empty folder and the instructions, in the temporary folder of the system.
    await fs
      .rm(folder, { recursive: true, force: true, maxRetries: 3 })
      .catch(() => undefined);
  }
}
