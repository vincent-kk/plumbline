import {
  type FileBlame,
  isUncommitted,
} from '@plumbline/core/tools/blame-engine';

/** Tells by its table whether a commit has the file: one that is only staged has lines of none, and nothing before them. */
export const isInHead = ({ groups }: FileBlame): boolean =>
  groups.some(
    ({ commit, previousCommit }) =>
      !isUncommitted(commit) || previousCommit !== undefined,
  );
