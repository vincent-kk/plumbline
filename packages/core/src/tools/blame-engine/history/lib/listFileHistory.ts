import {
  GIT_ERROR,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  gitCan,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import { readCutCommits, type RepoWorktree } from '#core/tools/repo';
import { FOLLOW_RENAMES } from '../../constants/gitTexts';
import { FILE_HISTORY_FORM } from '../constants/fileHistory';
import { SAME_CONTENT_MOVES } from '../constants/historyOptions';
import type { FileHistory } from '../types/history';
import { followEachSide, type FollowedSides } from './sides/followEachSide';
import { assertCommitId } from './utils/assertCommitId';
import { parseFileHistory } from './utils/parseFileHistory';
import { readStagedSource } from './utils/readStagedSource';

/** The option that limits the commits `log` prints; the number follows it. */
const MAX_COUNT = '-n';

/**
 * Lists the commits that changed `path`, from `head`, newest first, following a rename
 * to the file's older names, with mapped names and the file's paths on both sides of each. A file whose new name is only
 * staged has the history of the name that `head` knows.
 * @param limit - The most commits to return.
 * @param options - `background` for a list nobody asked for by a click. Where a partial clone lacks the contents that
 *   tell a renamed file, such a list follows only those with the same content, and says where it may go on.
 * @returns At most `limit` commits and whether there were more, or the git failure.
 * @throws TypeError (as a rejection) when `head` is not a full commit id.
 */
export async function listFileHistory(
  runner: GitRunner,
  wt: RepoWorktree,
  head: Sha,
  path: Uint8Array,
  limit: number,
  options: {
    readonly signal?: AbortSignal;
    readonly background?: boolean;
  } = {},
): Promise<Result<FileHistory, GitError>> {
  assertCommitId(head);
  const list = (moves: string, name: Uint8Array) =>
    runner.run(
      wt,
      [
        GIT_SUBCOMMAND.log,
        FOLLOW_RENAMES,
        moves,
        GIT_OPTION.useMailmap,
        GIT_OPTION.encodingUtf8,
        `${MAX_COUNT}${limit + 1}`,
        ...FILE_HISTORY_FORM,
        head,
        GIT_OPTION.beforePaths,
        Buffer.from(name).toString('utf8'),
      ],
      options,
    );
  const readOf = async (
    name: Uint8Array,
  ): Promise<Result<FollowedSides, GitError>> => {
    const known = await list(GIT_OPTION.detectMoves, name);
    const isUnsure = !known.ok && known.error.kind === GIT_ERROR.dataNotFetched;
    const output = isUnsure ? await list(SAME_CONTENT_MOVES, name) : known;
    if (!output.ok) {
      return output;
    }
    const text = Buffer.from(name).toString('utf8');
    const changes = parseFileHistory(output.value, text, isUnsure);
    if (await gitCan(runner, 'followsEachSide')) {
      return { ok: true, value: { changes, isCut: false } };
    }
    const plain = { changes, limit };
    return followEachSide(runner, wt, head, text, plain, options);
  };
  const found = await readOf(path);
  const source =
    found.ok && found.value.changes.length === 0
      ? await readStagedSource(runner, wt, head, path, options)
      : undefined;
  const listed = source === undefined ? found : await readOf(source);
  if (!listed.ok) {
    return listed;
  }
  const { changes: read, isCut } = listed.value;
  const isOpen = read.some(({ previous }) => previous === undefined);
  const cut = isOpen ? await readCutCommits(wt) : undefined;
  const entries = read.map((entry) =>
    cut?.has(entry.commit)
      ? { ...entry, parentIsMissing: true as const }
      : entry,
  );
  return {
    ok: true,
    value: {
      entries: entries.slice(0, limit),
      truncated: isCut || entries.length > limit,
    },
  };
}
