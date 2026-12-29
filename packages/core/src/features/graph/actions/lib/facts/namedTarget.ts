import { REF_FOLDER, type GraphRefs } from '#core/features/graph/data';
import type { Sha } from '#core/tools/git';
import { refuse } from '../engine/refuse';

/** Finds the commit of a branch or a tag by its whole name, or refuses the operation. */
export function namedTarget(
  { branches, remoteBranches, tags }: GraphRefs,
  ref: string,
): { readonly commit: Sha } {
  return (
    [...branches, ...remoteBranches].find((one) => one.ref === ref) ??
    tags.find(({ name }) => `${REF_FOLDER.tags}${name}` === ref) ??
    refuse('not-found')
  );
}
