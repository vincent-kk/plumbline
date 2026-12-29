import type { GraphRefs } from '#core/features/graph/data';
import type { StepRunner } from '../../types/operationSpec';
import type { Operations } from '../../types/operations';
import { headCommit } from './headCommit';

/**
 * Reads where the present branch and the others are now, as a rebase moves some of them along by a setting.
 * @param old - The references before.
 */
export async function moved(
  steps: Pick<StepRunner, 'refs'>,
  { branches, head }: GraphRefs,
): Promise<Operations['rebase']['done']> {
  const now = await steps.refs();
  const present = new Map(now.branches.map(({ commit, ref }) => [ref, commit]));
  const others = branches.flatMap(({ commit: before, name, ref }) => {
    const after = present.get(ref);
    const isOwn = head.kind === 'branch' && head.name === name;
    return isOwn || after === undefined || after === before
      ? []
      : [{ ref, before, after }];
  });
  return {
    ...{ before: headCommit(head), after: headCommit(now.head) },
    ...(others.length > 0 && { others }),
  };
}
