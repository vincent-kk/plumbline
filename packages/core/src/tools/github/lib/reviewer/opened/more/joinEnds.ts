import type {
  FilesFromEnd,
  PullNext,
  PullPieces,
} from '#core/tools/github/types/openedPull';

/**
 * Joins what came from the start with the files that came from the end, and tells where both go on. The files have met when
 * one side has a file at which the other one had arrived. Each goes on alone when GitHub has no more for the other.
 * @param before - What was known before these two answers.
 */
export function joinEnds(
  start: PullPieces,
  end: PullPieces,
  before: FilesFromEnd,
): PullPieces {
  const until = [...start.viewed.keys()].at(-1) ?? before.until;
  const [reached = before.reached] = end.viewed.keys();
  const hasMet =
    (before.reached !== undefined && start.viewed.has(before.reached)) ||
    (until !== undefined && end.viewed.has(until));
  const { files, threads } = start.next ?? {};
  const cursor = end.next?.files;
  const next: PullNext = {
    ...(threads !== undefined && { threads }),
    ...(!hasMet && files !== undefined && { files }),
    ...(!hasMet &&
      cursor !== undefined && { fromEnd: { before: cursor, reached, until } }),
  };
  return {
    viewed: new Map([...end.viewed, ...start.viewed]),
    threads: start.threads,
    ...(Object.keys(next).length > 0 && { next }),
  };
}
