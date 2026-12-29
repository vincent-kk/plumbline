import {
  GIT_DIFF_FORM,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  GitRunError,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';
import { parseChanges } from '@plumbline/tools/blame-engine/history';
import type { Change } from '../../types/change';
import { quotedPath } from '../names/quotedPath';
import { createKeeper, type Keeper } from './createKeeper';
import { createLines } from './createLines';

/** Which diff is read. */
export interface AskedDiff {
  /** What is staged against the last commit; else the files on the disk against the index. */
  readonly isStaged: boolean;
  /** How many lines around a change are given. */
  readonly context: number;
  /** Which files count, by path. */
  readonly paths: ReadonlySet<string>;
  /** Tells why the lines of a file are not kept. */
  readonly withhold: (
    file: Pick<Change, 'oldPath' | 'path' | 'status'>,
  ) => Change['withheld'];
}

/** The lists and the patches in one answer, in a form that no setting changes. */
const FORM = [
  ...['--raw', '--no-abbrev', '--numstat', GIT_OPTION.nulTerminated, '-p'],
  ...['--src-prefix=a/', '--dst-prefix=b/', '--inter-hunk-context=0'],
  ...GIT_DIFF_FORM,
  // It would start git in the submodule, with the settings kept there.
  '--ignore-submodules=dirty',
];
const HEADER = 'diff --git ';
const HUNK = '@@ ';
const SUBMODULE = '160000';
/** Between the lists and the patches. No entry of the lists is empty. */
const LISTS_END = Buffer.from([0, 0]);

const headerOf = ({ oldPath, path }: Pick<Change, 'oldPath' | 'path'>) =>
  `${HEADER}${quotedPath(`a/${oldPath ?? path}`)} ${quotedPath(`b/${path}`)}`;

/**
 * Reads the changes of tracked files with their lines.
 * @param room - How many characters may still be kept; it is taken from.
 */
export async function readDiff(
  runner: GitRunner,
  wt: Worktree,
  { context, isStaged, paths, withhold }: AskedDiff,
  room: { left: number },
  signal: AbortSignal,
): Promise<Result<readonly Change[], GitError>> {
  let files: readonly (Omit<Change, 'lines' | 'more'> & {
    readonly header: string;
  })[] = [];
  /** By the line that begins the patch of a file. A patch of any other is dropped. */
  const keepers = new Map<string, Keeper>();
  const takeLists = (lists: Buffer) => {
    files = parseChanges(lists)
      .filter(({ path }) => paths.has(path))
      .map(({ newMode, newId: _new, oldId: _old, oldMode, ...file }) => {
        const isModule = [oldMode, newMode].includes(SUBMODULE);
        const why =
          withhold(file) ??
          (isModule
            ? 'submodule'
            : file.additions === undefined
              ? 'binary'
              : undefined);
        return {
          ...{ ...file, header: headerOf(file) },
          ...(why && { withheld: why }),
        };
      });
    files
      .filter(({ withheld }) => withheld === undefined)
      .forEach(({ header }) => keepers.set(header, createKeeper(room)));
  };
  let keeper: Keeper | undefined;
  let isInHunk = false;
  // Every line of a content has a character before it, so none can look like a header.
  const patches = createLines((line) => {
    if (line.startsWith(HEADER)) {
      keeper = keepers.get(line);
      isInHunk = false;
    }
    isInHunk ||= line.startsWith(HUNK);
    if (isInHunk) {
      keeper?.take(line);
    }
  });
  let lists: Buffer | undefined = Buffer.alloc(0);
  const args = [
    ...[GIT_SUBCOMMAND.diff, ...(isStaged ? ['--cached'] : [])],
    ...[...FORM, `-U${context}`, GIT_OPTION.beforePaths],
  ];
  try {
    for await (const chunk of runner.stream(wt, args, { signal })) {
      if (lists === undefined) {
        patches.push(chunk);
        continue;
      }
      const all: Buffer = Buffer.concat([lists, chunk]);
      const end = all.indexOf(LISTS_END);
      lists = end === -1 ? all : undefined;
      if (end !== -1) {
        takeLists(all.subarray(0, end + 1));
        patches.push(all.subarray(end + LISTS_END.length));
      }
    }
  } catch (error) {
    if (error instanceof GitRunError) {
      return { ok: false, error: error.error };
    }
    throw error;
  }
  if (lists !== undefined) {
    takeLists(lists);
  }
  patches.end();
  const value = files.map(({ header, ...file }) => {
    const { isCut = false, lines = [], more = 0 } = keepers.get(header) ?? {};
    return { ...file, lines, more, isCut };
  });
  return { ok: true, value };
}
