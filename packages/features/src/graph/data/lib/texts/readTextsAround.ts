import type { GitRunner, Sha } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { CommitText } from '../../types/commitText';
import type { GraphPiece } from '../../types/graphRows';
import { firstSeenRows } from '../rows/firstSeenRows';
import { readGraphTexts } from './readGraphTexts';

/**
 * Reads the texts of the rows around `HEAD`, where a graph is opened, when it lies below the first rows.
 * @param piece - The first one of the graph.
 * @returns The texts by commit, without those that git could not give; nothing when the first rows are what is seen.
 */
export async function readTextsAround(
  runner: GitRunner,
  wt: RepoWorktree,
  { commits, idBytes, newIds }: GraphPiece,
  head: Sha | undefined,
  signal: AbortSignal,
): Promise<ReadonlyMap<Sha, CommitText> | undefined> {
  const bytes = Buffer.from(newIds.buffer, newIds.byteOffset, newIds.length);
  // The first piece names all of its commits first, so their numbers are places in its ids.
  const idOf = (commit: number) =>
    bytes.toString('hex', commit * idBytes, (commit + 1) * idBytes);
  const row = commits.findIndex((commit) => idOf(commit) === head);
  const [first, end] = firstSeenRows(row === -1 ? undefined : row);
  if (first === 0) {
    return undefined;
  }
  const ids = Array.from(commits.subarray(first, end), idOf);
  const texts = new Map<Sha, CommitText>();
  await readGraphTexts(
    ...([runner, wt, ids] as const),
    (text, at) => texts.set(ids[at] ?? '', text),
    signal,
  );
  return texts;
}
