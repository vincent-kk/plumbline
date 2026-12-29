import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { installProgram } from '#tools/__tests__/helpers/installProgram';
import type { ProgramOptions } from '../../types/programOptions';

/** What a start of the fake program was given. */
interface Start {
  readonly args: readonly string[];
  readonly environment: Readonly<Record<string, string>>;
  readonly folder: string;
  /** What was in that folder. */
  readonly found: readonly string[];
  /** The text of the file that an argument names, if one does. */
  readonly instructions?: string;
}

/**
 * Installs a program in a temporary folder that answers in lines of JSON as the test says. The options name no path
 * outside of that folder, so no program of this machine that asks a model is ever started.
 * @param name - Its name on `PATH`.
 * @param answer - The body of a function of the message `m`, which answers with `say(object)`. It is a text, for it runs
 *   in the program.
 */
export function fakeProgram(name: string, answer: string) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-fake-'));
  const file = (one: string) => path.join(root, one);
  const bin = file('bin');
  const body = `const at = args.indexOf('--system-prompt-file');
const note = (name, value) => fs.appendFileSync(${JSON.stringify(root)} + '/' + name, JSON.stringify(value) + '\\n');
note('starts', { args, environment: process.env, folder: process.cwd(), found: fs.readdirSync('.'),
  ...(at < 0 ? {} : { instructions: fs.readFileSync(args[at + 1], 'utf8') }) });
const say = (one) => process.stdout.write(JSON.stringify(one) + '\\n');
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  note('heard', m);
  ${answer}
});`;
  const install = (where: string, text = body) => installProgram(where, text);
  install(path.join(bin, name));
  const lines = (one: string): unknown[] =>
    fs.existsSync(file(one))
      ? fs
          .readFileSync(file(one), 'utf8')
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
      : [];
  return {
    ...{ bin, file, install },
    options: (extra: Partial<ProgramOptions> = {}): ProgramOptions => ({
      environment: { PATH: bin },
      fixedPaths: [],
      ...extra,
    }),
    starts: () => lines('starts') as Start[],
    /** Every message that was said to it. */
    heard: () => lines('heard') as Record<string, unknown>[],
    dispose: () =>
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }),
  };
}

export const never = new AbortController().signal;
