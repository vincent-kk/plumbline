import { spawnSync } from 'node:child_process';
import * as path from 'node:path';

/** Where the tokens and the comments of a file are, in bytes. */
export interface Reference {
  readonly tokens: readonly (readonly [number, number])[];
  readonly comments: readonly (readonly [number, number])[];
  /** The tool found an error, so that nothing is known. */
  readonly failed: boolean;
}

const MOST_BYTES = 2 ** 30;
const READERS = path.resolve('scripts/verify/comment-syntax/readers');

const outputOf = (
  command: string,
  args: readonly string[],
  input?: string,
): { readonly stdout: string; readonly stderr: string } => {
  const { error, stderr, stdout } = spawnSync(command, args, {
    ...{ encoding: 'utf8', maxBuffer: MOST_BYTES },
    ...(input !== undefined && { input }),
  });
  if (error !== undefined) {
    throw error;
  }
  return { stderr, stdout };
};

const listed =
  (command: string, ...args: readonly string[]) =>
  (names: readonly string[]): Reference[] =>
    outputOf(command, args, `${names.join('\n')}\n`)
      .stdout.trimEnd()
      .split('\n')
      .map((line) => JSON.parse(line));

/** A token as clang prints it, which can go over several lines. The next one begins where it ends. */
const RAW = /^(\w+) '[^]*?\tLoc=<[^\n]*?:(\d+):(\d+)>$/gm;

/** Reads one file by the raw tokens of clang, which know neither macros nor headers. */
const byClang = (name: string, text: Buffer): Reference => {
  const { stderr: printed } = outputOf('clang', [
    ...['-fsyntax-only', '-w', '-Xclang', '-dump-raw-tokens'],
    ...['-x', 'c++', '-std=c++20', name],
  ]);
  const starts = [0];
  for (let at = text.indexOf(10); at >= 0; at = text.indexOf(10, at + 1)) {
    starts.push(at + 1);
  }
  const found = Array.from(printed.matchAll(RAW), ([, kind, row, column]) => ({
    ...{ kind, start: (starts[Number(row) - 1] ?? 0) + Number(column) - 1 },
  }));
  const spans = found.map(({ kind, start }, at) => ({
    ...{ kind, span: [start, found[at + 1]?.start ?? text.length] as const },
  }));
  const of = (isWanted: (kind?: string) => boolean) =>
    spans.filter(({ kind }) => isWanted(kind)).map(({ span }) => span);
  return {
    // It calls the space between two tokens unknown, and also a mark that is alone.
    tokens: of(
      (kind) => kind !== 'comment' && kind !== 'unknown' && kind !== 'eof',
    ),
    comments: of((kind) => kind === 'comment'),
    failed: found.length === 0,
  };
};

/** The tools that tell the tokens of a language, by its name in the setting. */
export const REFERENCES: Readonly<
  Record<
    string,
    (names: readonly string[], texts: readonly Buffer[]) => Reference[]
  >
> = {
  Go: listed('go', 'run', path.join(READERS, 'tokens.go')),
  Python: listed('python3', path.join(READERS, 'tokens.py')),
  'C and C++': (names, texts) =>
    names.map((name, at) => byClang(name, texts[at] ?? Buffer.alloc(0))),
};
