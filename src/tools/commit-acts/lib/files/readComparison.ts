import type { CommitFiles } from '@tools/blame-engine/history';
import { shortId, type CommitSources } from '@tools/commit-facts';
import type { Sha } from '@tools/git';
import type { RepoWorktree } from '@tools/repo';
import type { Span } from '@tools/revisions';
import { cleanText } from '@tools/safe-text';

/** What a commit changed, as it is opened. */
export interface CommitComparison {
  /** The short id and the summary, which stay the same for all files and for some. */
  readonly title: string;
  readonly span: Span;
  /** Every file, whatever the limit is. */
  readonly changed: CommitFiles;
}

/**
 * Reads what a commit changed against its first parent, without the numbers of lines. The user pressed something, so git may fetch.
 * @param worktree - One that knows the commit.
 * @returns `undefined` when git cannot read it.
 */
export async function readComparison(
  { commits, history }: CommitSources,
  worktree: RepoWorktree,
  commit: Sha,
): Promise<CommitComparison | undefined> {
  const [infos, read] = await Promise.all([
    commits.read(worktree, [commit]),
    history.readFiles(worktree, commit, Number.POSITIVE_INFINITY, {
      // Nothing that is opened shows them.
      ...{ mayFetch: true, countsLines: false },
    }),
  ]);
  if (!read.ok) {
    return undefined;
  }
  const { parent } = read.value;
  const summary = infos.ok ? infos.value.get(commit)?.summary : undefined;
  return {
    title: [
      shortId(commit),
      ...(summary === undefined ? [] : [cleanText(summary)]),
    ].join(' '),
    span: { head: commit, ...(parent !== undefined && { base: parent }) },
    changed: read.value,
  };
}
