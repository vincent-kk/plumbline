import type {
  FileViewed,
  PullPart,
  PullPieces,
} from '#core/tools/github/types/openedPull';
import { readConnection } from '../readConnection';
import { readThread } from './readThread';

const VIEWED: ReadonlyMap<unknown, FileViewed> = new Map([
  ['VIEWED', 'viewed'],
  ['UNVIEWED', 'unviewed'],
  ['DISMISSED', 'dismissed'],
]);

/**
 * Reads a page of the files and one of the conversations.
 * @param asked - Which of them were asked for.
 * @returns Nothing when one of these cannot be read whole.
 */
export function readPieces(
  pull: object,
  asked: ReadonlySet<PullPart>,
): PullPieces | undefined {
  const { files, reviewThreads } = pull as {
    files?: unknown;
    reviewThreads?: unknown;
  };
  const none = { nodes: [], next: undefined };
  const viewed = asked.has('viewed') ? readConnection(files) : none;
  const talked = asked.has('threads') ? readConnection(reviewThreads) : none;
  const threads = talked?.nodes.map(readThread);
  if (
    viewed === undefined ||
    talked === undefined ||
    !threads?.every((one) => one !== undefined)
  ) {
    return undefined;
  }
  const states = viewed.nodes.flatMap((node) => {
    const { path, viewerViewedState } = (node ?? {}) as Partial<
      Record<string, unknown>
    >;
    const state = VIEWED.get(viewerViewedState);
    return typeof path === 'string' && state ? [[path, state] as const] : [];
  });
  const next = {
    ...(viewed.next !== undefined && { files: viewed.next }),
    ...(talked.next !== undefined && { threads: talked.next }),
  };
  return {
    ...{ viewed: new Map(states), threads },
    ...(Object.keys(next).length > 0 && { next }),
  };
}
