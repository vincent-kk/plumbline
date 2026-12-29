import type { StepRunner } from '#core/features/graph/actions/types/operationSpec';
import type { ReplayedCommit } from '#core/features/graph/actions/types/rawCommit';
import type { Sha } from '#core/tools/git';
import { refuse } from '../engine/refuse';
import { pathText } from '../paths/pathText';

/** git found files in conflict. */
const CONFLICTS = 1;

/**
 * Makes the change of a commit on other files, without a worktree.
 * @param tree - The files it is made on.
 * @returns The files after it.
 * @throws Refused with the files that conflict, and what ends the run when git could not make it.
 */
export async function replay(
  steps: StepRunner,
  tree: Sha,
  { commit, tree: theirs, parentTree }: ReplayedCommit,
): Promise<Sha> {
  if (tree === parentTree) {
    return theirs;
  }
  const { exitCode, giveUp, stdout } = await steps.compute({
    ...{ form: 'merge-trees', base: parentTree, ours: tree, theirs },
  });
  const [merged = '', ...names] = pathText(stdout).split('\0');
  if (exitCode === CONFLICTS) {
    const files = [...new Set(names.filter((name) => name !== ''))];
    refuse('would-conflict', { commit, files });
  }
  if (exitCode !== 0) {
    giveUp();
  }
  return merged;
}
