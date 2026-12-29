import { REF_FOLDER } from '@plumbline/core/src/features/graph/data/constants/refFolders';
import type { MadeUpRepository } from './madeUpRepository';

/**
 * Makes the repository with a branch checked out that was left alone while others went on.
 * @param row - That of the commit of `HEAD` when all commits are shown.
 * @param title - What this commit says.
 */
export function withHeadAt(
  repository: MadeUpRepository,
  row: number,
  title: string,
): MadeUpRepository {
  const { commits, refs } = repository;
  const commit = commits[row]?.commit ?? '';
  const name = 'left/alone';
  return {
    ...repository,
    commits: commits.map((one, at) =>
      at === row ? { ...one, subject: title } : one,
    ),
    refs: {
      ...refs,
      branches: [
        ...refs.branches,
        {
          ...{ ref: REF_FOLDER.branches + name, name, commit },
          committedAt: commits[row]?.at ?? 0,
        },
      ],
      head: { kind: 'branch', name, commit },
    },
  };
}
