import {
  readGraphChanges,
  readGraphRefs,
} from '@plumbline/core/features/graph/data';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import type { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import type { MadeUpRepository } from '../../app/graph/data/madeUpRepository';

/** Gives what the made-up host needs to show the same commits and references as the real one. */
export async function madeUpOf(
  repository: TestRepository,
): Promise<MadeUpRepository> {
  const worktree = repository.worktree();
  const [refs, changes] = await Promise.all([
    readGraphRefs(testRunner(), worktree),
    readGraphChanges(testRunner(), worktree),
  ]);
  if (!refs.ok || !changes.ok) {
    throw new Error('git could not read the repository');
  }
  const format = '--format=%H%x00%P%x00%an%x00%at%x00%s';
  const commits = repository
    .text(['log', '--all', '--date-order', format])
    .split('\n')
    .map((line) => {
      const [commit = '', parents = '', author = '', at, subject = ''] =
        line.split('\0');
      return {
        ...{ commit, author, subject, at: Number(at) },
        parents: parents.split(' ').filter(Boolean),
      };
    });
  return {
    ...{ name: 'repo', commits, pulls: new Map() },
    ...{ refs: refs.value, changes: changes.value },
  };
}
