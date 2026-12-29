import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  fieldsForm,
  readRecords,
  type GitRunner,
  type Sha,
} from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { ORDER_OPTION } from '../../constants/orderOptions';
import { FIRST_PIECE_ROWS } from '../../constants/pieces';
import type { CommitText } from '../../types/commitText';
import type { GraphSelection } from '../../types/graphRows';

const FORM = fieldsForm(['%H', '%s', '%aN', '%at']);
/** What git keeps inside a stash comes among the first commits and has no row. */
const INSIDE_STASH = 2;

/**
 * Reads the texts of the first rows of a graph by a walk of its own, so that they come as early as the rows: those
 * have to be read first for a question by their ids.
 * @param selection - That of the rows.
 * @returns The texts by commit; fewer or none when git failed or `signal` was aborted, since they can be asked for later.
 */
export async function readFirstTexts(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  { firstParentOnly, order, starts, stashes }: GraphSelection,
  signal?: AbortSignal,
): Promise<ReadonlyMap<Sha, CommitText>> {
  const texts = new Map<Sha, CommitText>();
  if (starts.length === 0) {
    return texts;
  }
  const count = FIRST_PIECE_ROWS + INSIDE_STASH * stashes.length;
  const args = [
    GIT_SUBCOMMAND.log,
    ORDER_OPTION[order],
    `--max-count=${count}`,
    ...(firstParentOnly ? [GIT_OPTION.firstParent] : []),
    GIT_OPTION.encodingUtf8,
    GIT_OPTION.noShowSignature,
    GIT_OPTION.nulTerminated,
    FORM.option,
    GIT_OPTION.stdin,
  ];
  const stdin = Buffer.from(`${starts.join('\n')}\n`);
  try {
    const read = await runner.run(wt, args, {
      ...{ background: true, stdin, signal },
    });
    const records = read.ok ? readRecords(read.value, FORM.count) : [];
    for (const [commit = '', title = '', author = '', time = ''] of records) {
      texts.set(commit, { title, author, authorTime: Number(time) });
    }
  } catch {
    // The rows are read by a call of their own, which tells what is wrong.
  }
  return texts;
}
