import type { GraphRefs } from '@plumbline/core/features/graph/data';

/**
 * Gives the remote that a tag goes to: the one that the current branch follows, else the first.
 * @returns An empty name when there is no remote.
 */
export function defaultRemote(
  { branches, head, remoteBranches }: GraphRefs,
  [first = '']: readonly string[],
): string {
  const current = head.kind === 'branch' ? head.name : undefined;
  const upstream = branches.find(({ name }) => name === current)?.upstream;
  const isKept = remoteBranches.some(({ ref }) => ref === upstream?.ref);
  return (isKept ? upstream?.there?.remote : undefined) ?? first;
}
