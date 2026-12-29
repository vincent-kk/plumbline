import { REF_FOLDER } from '#core/features/graph/data';
import type { RemoteBranchFacts } from '../../types/facts';

/**
 * Tells whether a branch is the default one of its remote; nothing when that cannot be told.
 * @param known - Where `HEAD` of the remote leads. A fetch puts the name there behind the remote, and a clone the one here;
 *   they differ where the settings give branches other names. A name outside the folder of the remote is of a clone, and
 *   tells of no other branch what that is.
 */
export function isDefaultThere(
  known: string | undefined,
  { name, ref, remote }: Pick<RemoteBranchFacts, 'name' | 'ref' | 'remote'>,
): boolean | undefined {
  const folder = `${REF_FOLDER.remoteBranches}${remote}/`;
  if (known === ref || known === `${folder}${name}`) {
    return true;
  }
  return known?.startsWith(folder) ? false : undefined;
}
