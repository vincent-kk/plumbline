import type { LineOrigin } from '@plumbline/core/tools/blame-engine/history';
import { COMMIT_READS, LINE_HISTORY_LIMIT } from '#vscode/tools/commit-facts';
import { SIDE_BAR } from '../../constants/presentation';
import type { HistorySource, NoHistory } from '../../types/history';
import type { Subject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import { withoutCommit } from '../model/withoutCommit';

/**
 * Tells where the history of the cursor line comes from: from the commit that blame names back.
 * @param origin - Where that commit has the line.
 * @param subject - What the line is about.
 */
export function lineSource(
  { commits, history }: Pick<SideBarDependencies, 'commits' | 'history'>,
  origin: LineOrigin | undefined,
  subject: Subject,
): HistorySource | NoHistory {
  if (subject.kind !== 'commit') {
    return withoutCommit(subject);
  }
  if (origin === undefined) {
    return { kind: 'note', text: SIDE_BAR.panel.empty };
  }
  const { worktree } = subject;
  const { commit, line, previous } = origin;
  const textOf = (path: Uint8Array) => Buffer.from(path).toString('utf8');
  return {
    kind: 'source',
    key: JSON.stringify([
      worktree.gitDir,
      commit,
      Buffer.from(origin.path).toString('hex'),
      line,
    ]),
    worktree,
    restMs: COMMIT_READS.restMs,
    first: async () => {
      const infos = await commits.read(worktree, [commit]);
      const info = infos.ok ? infos.value.get(commit) : undefined;
      return (
        info && {
          commit,
          authorName: info.authorName,
          authorEmail: info.authorMail,
          authorTime: info.authorTime,
          summary: info.summary,
          path: textOf(origin.path),
          line,
          ...(previous && {
            previous: { commit: previous.commit, path: textOf(previous.path) },
          }),
        }
      );
    },
    read: async (signal) => {
      const listed = await history.readLines(
        worktree,
        origin,
        LINE_HISTORY_LIMIT,
        { signal },
      );
      return listed.ok ? listed.value : undefined;
    },
  };
}
