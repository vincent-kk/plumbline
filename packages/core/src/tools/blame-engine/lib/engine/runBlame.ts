import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '../../constants/errorKinds';
import type { BlameOptions } from '../../types/blameSettings';
import type { BlameError, FileBlame } from '../../types/fileBlame';
import { countLines } from '../parse/countLines';
import { parsePorcelain } from '../parse/parsePorcelain';
import { asBlameError } from '../errors/asBlameError';
import { readRevisionLineCount } from './utils/readRevisionLineCount';
import { refusedIgnoreFile } from './utils/refusedIgnoreFile';

/** Makes `blame` print the porcelain format. */
const PORCELAIN = '--porcelain';

/** Makes `blame` take the file's content from the file named next. */
const CONTENTS = '--contents';

/** The file name that stands for standard input. */
const STANDARD_INPUT = '-';

/**
 * Blames a whole file once, as a background call (cards `bl-1`, `bl-3`): at `revision`,
 * or, when `revision` is `undefined`, `contents` or else the file on disk, passed on
 * standard input with `--contents -` (card `bl-11`). The strict check takes the line
 * count of the same content: `cat-file blob <revision>:<path>`, or the bytes passed.
 * When git refuses the ignore file, the blame runs again with `options.fallback`.
 * `lazyFetch` lets both calls fetch what a partial clone lacks, for a user's request;
 * otherwise they run as background calls, which never fetch (card `git-5`).
 * @returns The table and the options it was made with, `not-blameable` for an exit 128,
 *   `deferred-partial-clone` for data a partial clone lacks, `truncated`, or the failure.
 */
export async function runBlame(
  runner: GitRunner,
  wt: RepoWorktree,
  file: Uint8Array,
  revision: Sha | undefined,
  options: BlameOptions,
  {
    signal,
    lazyFetch = false,
    contents,
  }: { signal?: AbortSignal; lazyFetch?: boolean; contents?: Uint8Array } = {},
): Promise<Result<{ blame: FileBlame; options: BlameOptions }, BlameError>> {
  const name = Buffer.from(file).toString();
  let lineCount: number;
  let stdin: Uint8Array | undefined;
  if (revision === undefined) {
    const absolute = path.join(wt.root, name);
    if (contents === undefined && !fs.existsSync(absolute)) {
      return { ok: false, error: { kind: BLAME_ERROR.notBlameable } };
    }
    stdin = contents ?? fs.readFileSync(absolute);
    lineCount = countLines(stdin);
  } else {
    const counted = await readRevisionLineCount(runner, wt, revision, name, {
      signal,
      lazyFetch,
    });
    if (!counted.ok) {
      return counted;
    }
    lineCount = counted.value;
  }
  const at = revision === undefined ? [CONTENTS, STANDARD_INPUT] : [revision];
  const blameWith = (chosen: BlameOptions) =>
    runner.run(
      wt,
      [
        GIT_SUBCOMMAND.blame,
        PORCELAIN,
        ...chosen.args,
        ...at,
        GIT_OPTION.beforePaths,
        name,
      ],
      {
        background: !lazyFetch,
        signal,
        ...(stdin === undefined ? {} : { stdin }),
      },
    );
  let used = options;
  let output = await blameWith(used);
  if (!output.ok && used.fallback && refusedIgnoreFile(output.error)) {
    used = used.fallback;
    output = await blameWith(used);
  }
  if (!output.ok) {
    return { ok: false, error: asBlameError(output.error, wt.partialClone) };
  }
  const parsed = parsePorcelain(output.value, lineCount, file);
  return parsed.ok
    ? { ok: true, value: { blame: parsed.value, options: used } }
    : parsed;
}
