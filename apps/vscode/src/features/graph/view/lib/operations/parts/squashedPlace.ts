import type { AskedOrder } from '#vscode/features/graph/view/types/asked';
import type { NameOf } from '#vscode/features/graph/view/types/nameOf';
import { listed } from '../utils/listed';

/** The most commits that are named with their titles, which are long. */
const NAMED = 3;

/**
 * Says what will lie above and below a joined commit of all that lies between the picked ones now, which
 * nobody can see from what was picked. A command joins them where the oldest is, a drag where they are
 * dropped.
 * @returns Nothing for commits that follow each other.
 */
export function squashedPlace(
  { between, groups }: AskedOrder,
  nameOf: NameOf,
): readonly string[] {
  const at = groups.findIndex(({ commits }) => commits.length > 1);
  // The oldest group comes first.
  const isBelow = (id: string) =>
    groups.findIndex(({ commits }) => commits.includes(id)) < at;
  const told = (label: string, ids: readonly string[]) =>
    ids.length === 0 ? [] : [`${label}: ${listed(ids.map(nameOf), NAMED)}`];
  return [
    ...told(
      'Will lie above it',
      between.filter((id) => !isBelow(id)),
    ),
    ...told('Will lie below it', between.filter(isBelow)),
  ];
}
