import * as path from 'node:path';
import {
  groupsWithin,
  isUncommitted,
  type BlameGroup,
} from '@plumbline/tools/blame-engine';
import type { Result, Sha } from '@plumbline/tools/git';
import { readCutCommits, readHead } from '@plumbline/tools/repo';
import type {
  CommitOfLines,
  PullAnswer,
  TraceAnswer,
} from '../../types/answers';
import type { LineRange, TraceCommand } from '../../types/command';
import type { Session } from '../../types/session';
import { toldCommit } from '../commits/toldCommit';
import { failureOf } from '../failures/failureOf';
import { groupByPull } from '../pulls/groupByPull';
import { lookUpPulls } from '../pulls/lookUpPulls';
import { explainNoFile } from './explainNoFile';
import { joinRanges } from './joinRanges';

/** What is known of a commit at which a shallow clone ends: git gives it the lines of all that were before it, too. */
const BEHIND_THE_END: PullAnswer = {
  ...{ certainty: 'unknown', why: 'history-cut' },
};

const failed = (error: string) => ({ ok: false, error }) as const;

/** Gives the lines of each commit within the asked ones, in the order in which the commits come first. */
function linesByCommit(groups: readonly BlameGroup[], { from, to }: LineRange) {
  const lines = new Map<Sha, LineRange[]>();
  for (const { commit, count, finalLine } of groups) {
    const own = lines.get(commit) ?? [];
    lines.set(commit, own);
    own.push({
      from: Math.max(from, finalLine),
      to: Math.min(to, finalLine + count - 1),
    });
  }
  return new Map([...lines].map(([id, own]) => [id, joinRanges(own)]));
}

/**
 * Finds the pull requests that the present lines of a file come from.
 * @param folder - The folder that the file is named from.
 * @returns The answer, or a sentence that says why there is none.
 */
export async function readTrace(
  session: Session,
  { file, lines: asked }: TraceCommand,
  folder: string,
): Promise<Result<TraceAnswer, string>> {
  const reason = await explainNoFile(file, folder);
  if (reason !== undefined) return failed(reason);
  const located = await session.locator.locate(path.resolve(folder, file));
  if (!located.ok) return failed(failureOf(located.error));
  if (located.value === undefined) {
    return failed(`${file} is in no git repository.`);
  }
  const { path: inTree, worktree } = located.value;
  const head = await readHead(session.runner, worktree);
  if (!head.ok) return failed(failureOf(head.error));
  if (head.value === undefined) {
    return failed('This repository has no commit yet.');
  }
  const blamed = await session.engine.blameFile(worktree, inTree, head.value);
  if (!blamed.ok) return failed(failureOf(blamed.error));
  const { blame, pendingStore } = blamed.value;
  const { from, to } = asked ?? { from: 1, to: blame.lineCount };
  if (to > blame.lineCount) {
    return failed(`${file} has ${blame.lineCount} lines.`);
  }
  const own = linesByCommit(groupsWithin(blame, from, to), { from, to });
  const ids = [...own.keys()].filter((id) => !isUncommitted(id));
  const cut = await readCutCommits(worktree);
  const [infos, pulls] = await Promise.all([
    session.commits.read(worktree, ids),
    lookUpPulls(
      session,
      worktree,
      ids.filter((id) => !cut.has(id)),
    ),
    // With an ignore file the first answer lacks marks that the extension shows, so that it is stored by a call of its own.
    pendingStore && session.engine.blameWithMarks(worktree, inTree, head.value),
  ]);
  if (!infos.ok) return failed(failureOf(infos.error));
  return {
    ok: true,
    value: {
      file,
      lines: { from, to },
      groups: groupByPull(
        ids.map((id): CommitOfLines => ({
          ...toldCommit(id, infos.value.get(id)),
          lines: own.get(id) ?? [],
        })),
        new Map([
          ...pulls,
          ...[...cut].map((id) => [id, BEHIND_THE_END] as const),
        ]),
      ),
      uncommitted: [...own]
        .filter(([id]) => isUncommitted(id))
        .flatMap(([, lines]) => lines),
    },
  };
}
