import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import type { ToldCommit } from '../../types/answers';

/** Gives a commit as the program tells it. A commit that git has no names for keeps its id alone. */
export const toldCommit = (id: string, info?: CommitInfo): ToldCommit => ({
  id,
  author: info?.authorName ?? '',
  date:
    info === undefined ? '' : new Date(info.authorTime * 1000).toISOString(),
  title: info?.summary ?? '',
});
