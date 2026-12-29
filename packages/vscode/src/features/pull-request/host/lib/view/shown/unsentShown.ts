import type { Unsent } from '#vscode/features/pull-request/host/types/unsent';
import type { ToPage } from '#vscode/features/pull-request/host/types/toPage';

/** Makes what waits to be sent, by the files that it belongs to. */
export function unsentShown({
  comments,
  ticks,
}: Unsent): Extract<ToPage, { kind: 'unsent' }> {
  const counts = new Map<string, number>();
  comments.forEach(({ path }) => counts.set(path, (counts.get(path) ?? 0) + 1));
  return {
    kind: 'unsent',
    ticks: Object.fromEntries(
      [...ticks].map(([path, { isViewed }]) => [path, isViewed]),
    ),
    comments: Object.fromEntries(counts),
  };
}
