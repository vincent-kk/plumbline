import { repositoryName } from '@plumbline/core/tools/github';
import type { OpenState } from '../../types/review';

/** Names a pull request of a worktree, by which it is known in this window. */
export const pullName = ({
  number,
  place: { repository, worktree },
}: Pick<OpenState, 'number' | 'place'>): string =>
  JSON.stringify([worktree.gitDir, repositoryName(repository), number]);
