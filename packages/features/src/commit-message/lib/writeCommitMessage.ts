import type { GitError, Result } from '@plumbline/tools/git';
import { MOST_ANSWER, MOST_CHARACTERS } from '../constants/limits';
import type {
  CommitMessage,
  MessageFailure,
  MessageParts,
  MessageRequest,
} from '../types/commitMessage';
import type { Change, Withheld } from '../types/change';
import { readChanges } from './changes/readChanges';
import { readStatus, type CommitStatus } from './changes/readStatus';
import { cleanAnswer } from './texts/cleanAnswer';
import { listFiles } from './texts/listFiles';
import { makeQuestion } from './texts/makeQuestion';
import { readLastCommits } from './texts/readLastCommits';
import { shareRoom } from './texts/shareRoom';

const failed = (error: MessageFailure) => ({ ok: false, error }) as const;
const ofGit = (error: GitError) =>
  failed(
    error.kind === 'cancelled' ? { kind: 'cancelled' } : { kind: 'git', error },
  );

const hasChanges = ({ staged, unstaged, untracked }: CommitStatus) =>
  staged.size + unstaged.size + untracked.length > 0;

const pathsOf = (changes: readonly Change[], why: readonly Withheld[]) =>
  changes.flatMap(({ path, withheld }) =>
    withheld !== undefined && why.includes(withheld) ? [path] : [],
  );

/**
 * Has a message written for what the user is about to commit: what is staged, or everything when nothing is. It changes
 * nothing in the repository, and asks once at the most.
 * @param signal - Ends the reading and the writing.
 * @returns The message and what was not sent for it, or why there is none.
 */
export async function writeCommitMessage<F>(
  { runner, write }: MessageParts<F>,
  { hint, settings, wt }: MessageRequest,
  signal: AbortSignal,
): Promise<Result<CommitMessage, F | MessageFailure>> {
  const status = await readStatus(runner, wt, signal);
  if (!status.ok) {
    return ofGit(status.error);
  }
  const { hasConflicts, isFirst } = status.value;
  if (hasConflicts) {
    return failed({ kind: 'conflicts' });
  }
  if (!hasChanges(status.value)) {
    return failed({ kind: 'no-changes' });
  }
  const { namesOnly } = settings;
  const [commits, changes] = await Promise.all([
    isFirst
      ? ({ ok: true, value: [] } as const)
      : readLastCommits(runner, wt, signal),
    readChanges(runner, wt, status.value, namesOnly, signal),
  ]);
  if (!commits.ok) {
    return ofGit(commits.error);
  }
  if (!changes.ok) {
    return ofGit(changes.error);
  }
  if (changes.value.length === 0) {
    // They were undone since the status was read.
    return failed({ kind: 'no-changes' });
  }
  const { blocks, shortened } = shareRoom(changes.value, MOST_CHARACTERS);
  const files = listFiles(changes.value);
  const parts = { commits: commits.value, files, blocks, hint };
  const answer = await write(makeQuestion(parts, settings), signal);
  if (!answer.ok) {
    return answer;
  }
  if (signal.aborted) {
    return failed({ kind: 'cancelled' });
  }
  const message = cleanAnswer(answer.value);
  if (message === '' || message.length > MOST_ANSWER) {
    return failed({ kind: message === '' ? 'empty-answer' : 'long-answer' });
  }
  const after = await readStatus(runner, wt, signal);
  if (signal.aborted) {
    return failed({ kind: 'cancelled' });
  }
  const isSame =
    after.ok &&
    after.value.base === status.value.base &&
    !after.value.hasConflicts &&
    hasChanges(after.value);
  return {
    ok: true,
    value: {
      message,
      isOutdated: !isSame,
      namesOnly: pathsOf(changes.value, ['rule']),
      shortened: [
        ...pathsOf(changes.value, ['generated', 'large']),
        ...shortened,
      ],
    },
  };
}
