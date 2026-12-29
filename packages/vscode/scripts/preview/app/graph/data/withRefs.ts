import { REF_FOLDER } from '@plumbline/core/src/features/graph/data/constants/refFolders';
import type { Asked } from '../host/asked';
import type { MadeUpRepository } from './madeUpRepository';

/**
 * Makes the repository as it is after an operation that changes references only, or after an abort,
 * which leaves nothing to end. Every other one leaves it as it was, and only its outcome is told.
 */
export function withRefs(
  repository: MadeUpRepository,
  { commit, name = '', operation, ref, text = '' }: Asked,
): MadeUpRepository {
  const { refs } = repository;
  const changed = (more: Partial<typeof refs>) => ({
    ...repository,
    refs: { ...refs, ...more },
  });
  const branch = (made: string) => ({
    ...{ ref: REF_FOLDER.branches + made, name: made, commit },
    committedAt:
      repository.commits.find((one) => one.commit === commit)?.at ?? 0,
  });
  switch (operation) {
    case 'switch-branch':
      return changed({ head: { kind: 'branch', name, commit } });
    case 'track-branch': {
      const made = { ...branch(text), ...(ref && { upstream: { ref } }) };
      return changed({
        branches: [...refs.branches.filter((one) => one.name !== text), made],
        head: { kind: 'branch', name: text, commit },
      });
    }
    case 'check-out-commit':
      return changed({ head: { kind: 'detached', commit } });
    case 'create-branch':
      return changed({ branches: [...refs.branches, branch(text)] });
    case 'delete-branch':
      return changed({
        branches: refs.branches.filter((one) => one.name !== name),
      });
    case 'rename-branch':
      return changed({
        branches: refs.branches.map((one) =>
          one.name === name
            ? { ...one, name: text, ref: REF_FOLDER.branches + text }
            : one,
        ),
        ...(refs.head.kind === 'branch' &&
          refs.head.name === name && { head: { ...refs.head, name: text } }),
      });
    case 'delete-remote-branch':
      return changed({
        remoteBranches: refs.remoteBranches.filter((one) => one.ref !== ref),
      });
    case 'forget-remote-branch': {
      const { goneUpstream: _, ...rest } = changed({
        remoteBranches: refs.remoteBranches.filter((one) => one.ref !== ref),
      });
      return rest;
    }
    case 'create-tag':
      return changed({ tags: [...refs.tags, { name: text, commit }] });
    case 'delete-tag':
      return changed({ tags: refs.tags.filter((one) => one.name !== name) });
    case 'abort': {
      const { changed: files, untracked } = repository.changes;
      const changes = { changed: files, untracked, conflicted: 0 };
      return { ...repository, changes };
    }
    case 'drop-stash':
      return changed({
        stashes: refs.stashes
          .filter((one) => one.commit !== commit)
          .map((one, index) => ({ ...one, name: `stash@{${index}}` })),
      });
    default:
      return repository;
  }
}
