import type { Result } from '#core/tools/git';
import type { PullNext, PullPieces } from '#core/tools/github/types/openedPull';
import type { GithubFailure } from '#core/tools/github/types/pulls';
import type { Endpoint } from '../../client/endpoint';
import { askPieces } from './more/askPieces';
import { joinEnds } from './more/joinEnds';
import { piecesFromEnd } from './more/piecesFromEnd';
import { piecesFromStart } from './more/piecesFromStart';

const NOTHING: Result<PullPieces, never> = {
  ...{ ok: true, value: { viewed: new Map(), threads: [] } },
};

/**
 * Asks for the next files and conversations of a pull request in one question, and at the same time for the files that go
 * towards them from the end, when `next` says so. A failure of the end alone costs time and nothing else: the rest is read
 * from the start.
 * @param next - What the answer before said.
 */
export async function askMorePull(
  endpoint: Endpoint,
  number: number,
  next: PullNext,
  signal: AbortSignal | undefined,
): Promise<Result<PullPieces, GithubFailure>> {
  const { files, fromEnd } = next;
  const ofStart = piecesFromStart(next);
  const [start, end] = await Promise.all([
    ofStart.parts.size > 0
      ? askPieces(endpoint, number, ofStart, signal)
      : NOTHING,
    fromEnd && askPieces(endpoint, number, piecesFromEnd(fromEnd), signal),
  ]);
  if (!start.ok || fromEnd === undefined || end === undefined) {
    return start;
  }
  if (!end.ok) {
    return files === undefined ? end : start;
  }
  return { ok: true, value: joinEnds(start.value, end.value, fromEnd) };
}
