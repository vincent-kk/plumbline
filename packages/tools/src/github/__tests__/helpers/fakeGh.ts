import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { installProgram } from '#tools/__tests__/helpers/installProgram';
import type { GhOptions } from '../../types/auth';

/** What the fake `gh` does; it never reads a stored credential. */
export interface FakeGhBehavior {
  /** What it prints for each `--hostname`; the word `$count` becomes the start's number. */
  readonly tokens?: Readonly<Record<string, string>>;
  /** The exit code when it knows the host; 1 otherwise. */
  readonly exitCode?: number;
  /** Whether it runs on until `release` before it prints. */
  readonly isHeld?: boolean;
}

/**
 * Installs an executable named `gh` in a temporary folder. The options it gives name no
 * path outside that folder, not even one of the system, so the `gh` of this machine is never started.
 */
export function fakeGh(behavior: FakeGhBehavior = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-gh-'));
  const log = path.join(folder, 'calls');
  const holdFile = path.join(folder, 'hold');
  const hold = () => fs.writeFileSync(holdFile, '');
  if (behavior.isHeld) {
    hold();
  }
  const given = {
    ...{ log, holdFile, environment: path.join(folder, 'environment') },
    ...{ tokens: behavior.tokens ?? {}, exitCode: behavior.exitCode ?? 0 },
  };
  const body = `const given = ${JSON.stringify(given)};
fs.appendFileSync(given.log, [self, process.cwd(), args.join(' ')].join('|') + '\\n');
fs.appendFileSync(given.environment, Object.entries(process.env).map((one) => one.join('=') + '\\n').join(''));
const count = fs.readFileSync(given.log, 'utf8').trim().split('\\n').length;
console.error('warning: stderr-secret expires soon');
const token = given.tokens[args[3]];
const answer = () => {
  // It ends with the folder, so that no test leaves a process behind.
  if (fs.existsSync(given.holdFile)) {
    setTimeout(answer, 20);
  } else if (token === undefined) {
    process.exitCode = 1;
  } else {
    console.log(token.replace('$count', count));
    process.exitCode = given.exitCode;
  }
};
answer();`;
  const install = (file: string) => installProgram(file, body);
  const bin = path.join(folder, 'bin');
  const lines = (name: string) => {
    const file = path.join(folder, name);
    return fs.existsSync(file)
      ? fs.readFileSync(file, 'utf8').trim().split('\n')
      : [];
  };
  return {
    folder,
    install,
    /** Options that find a `gh` installed in `bin`, and no other. */
    options: (extra: Partial<GhOptions> = {}): GhOptions => ({
      environment: { PATH: bin },
      fixedPaths: [],
      ...extra,
    }),
    /** Installs `gh` where `options` finds it. */
    onPath: () => install(path.join(bin, 'gh')),
    /** Each start as the path that ran, its folder and its arguments. */
    calls: () =>
      lines('calls').map((line) => {
        const [file = '', cwd = '', args = ''] = line.split('|');
        return { file, cwd, args };
      }),
    environment: () => lines('environment'),
    /** Makes every `gh` that has not printed yet wait. */
    hold,
    /** Lets every held `gh` print and end. */
    release: () => fs.rmSync(holdFile, { force: true }),
    dispose: () =>
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }),
  };
}
