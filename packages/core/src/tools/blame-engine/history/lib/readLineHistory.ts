import {
  GIT_DIFF_FORM,
  GIT_ERROR,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  GitRunError,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import { readCutCommits, type RepoWorktree } from '#core/tools/repo';
import {
  LINE_FORMAT,
  LINE_HISTORY_BYTES_MAX,
  LINE_PATCH,
} from '../constants/lineHistory';
import type {
  LineChange,
  LineHistory,
  LineHistoryOptions,
  LinePlace,
} from '../types/history';
import { assertCommitId } from './utils/assertCommitId';
import { assertLineNumber } from './utils/assertLineNumber';
import { createChangeReader } from './utils/createChangeReader';

/** What git says of a path also when the folders on the way to it were not fetched. */
const NO_PATH = /There is no path/;

/**
 * Lists the commits that changed any of some lines, newest first, back from a commit: for one line from the
 * one blame names for it, and for several from `HEAD`, since each of them has a commit of its own.
 * @param place - The lines, by the path and the numbers in that commit.
 * @param limit - The most commits to return.
 * @returns The commits, or the git failure: `fatal` for a path or a line the commit does not
 *   have, `data-not-fetched` when a partial clone lacks what `mayFetch` would have brought.
 * @throws TypeError (as a rejection) when the commit is no full commit id or a line is no line number.
 */
export async function readLineHistory(
  runner: Pick<GitRunner, 'stream'>,
  wt: RepoWorktree,
  { commit, path, line, lastLine = line }: LinePlace,
  limit: number,
  { signal, mayFetch = false, onEntries }: LineHistoryOptions = {},
): Promise<Result<LineHistory, GitError>> {
  assertCommitId(commit);
  assertLineNumber(line);
  assertLineNumber(lastLine);
  const reader = createChangeReader();
  const entries: LineChange[] = [];
  let cut: ReadonlySet<Sha> | undefined;
  const take = async (more: readonly LineChange[]) => {
    if (more.some(({ previous }) => previous === undefined)) {
      cut ??= await readCutCommits(wt);
    }
    entries.push(
      ...more.map((entry) =>
        cut?.has(entry.commit)
          ? { ...entry, parentIsMissing: true as const }
          : entry,
      ),
    );
    // Whoever ended it meanwhile wants to hear no more.
    if (more.length > 0 && signal?.aborted !== true) {
      onEntries?.(entries.slice(0, limit));
    }
  };
  let size = 0;
  try {
    for await (const chunk of runner.stream(
      wt,
      [
        GIT_SUBCOMMAND.log,
        `-L${line},${lastLine}:${Buffer.from(path).toString('utf8')}`,
        `-n${limit + 1}`,
        GIT_OPTION.useMailmap,
        GIT_OPTION.encodingUtf8,
        ...GIT_DIFF_FORM,
        ...LINE_PATCH,
        LINE_FORMAT,
        commit,
        GIT_OPTION.beforePaths,
      ],
      { signal, background: !mayFetch },
    )) {
      await take(reader.push(chunk));
      size += chunk.length;
      if (size > LINE_HISTORY_BYTES_MAX) {
        break;
      }
    }
  } catch (error) {
    if (error instanceof GitRunError) {
      const { error: failure } = error;
      const isUnfetched =
        wt.partialClone &&
        !mayFetch &&
        failure.kind === GIT_ERROR.fatal &&
        NO_PATH.test(failure.stderr);
      return {
        ok: false,
        error: isUnfetched
          ? { kind: GIT_ERROR.dataNotFetched, stderr: failure.stderr }
          : failure,
      };
    }
    throw error;
  }
  const isCut = size > LINE_HISTORY_BYTES_MAX;
  await take(reader.end(isCut));
  return {
    ok: true,
    value: {
      entries: entries.slice(0, limit),
      truncated: isCut || entries.length > limit,
    },
  };
}
