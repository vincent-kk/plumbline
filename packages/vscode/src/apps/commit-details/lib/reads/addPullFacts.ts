import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import { pullFacts } from '#vscode/tools/pull-words';
import type { DetailsFacts } from '../../types/detailsFacts';
import type { CommitSubject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import type { ReadFacts } from './startFactReads';

/** Adds to what was read of a commit what is known of its pull requests and its picture now. */
export function addPullFacts(
  deps: SideBarDependencies,
  subject: CommitSubject,
  info: CommitInfo,
  { files, repositoryUrls, told }: ReadFacts,
): DetailsFacts {
  const { worktree, commit } = subject;
  return {
    subject,
    info,
    commits: new Map(),
    ...told,
    ...(files && { files }),
    ...(repositoryUrls && { repositoryUrls }),
    ...pullFacts(deps, worktree, commit),
  };
}
