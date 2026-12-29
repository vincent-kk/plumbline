import type { Result } from '#core/tools/git';
import type { ApiHost } from '../../types/auth';
import type { GithubFailure } from '../../types/pulls';
import type { RequestStop } from '../../types/requestStop';
import type { TokenMemory } from '../auth/createTokenMemory';
import type { ApiRequest, ApiResponse } from '#core/tools/https-request';
import type { Sender } from './createSender';
import {
  AUTH_REQUIRED,
  sendOnce,
  type AnsweredEnd,
  type ReadResponse,
} from './sendOnce';
import { stopSignals } from './stopSignals';
import { untilAborted } from './untilAborted';

/** Sends what writes, once, with the token of the answer that is read. */
export type Write = <T>(
  request: Omit<ApiRequest, 'headers'>,
  read: (response: ApiResponse) => Result<T, GithubFailure>,
) => Promise<Result<T, GithubFailure>>;

/** Sends a request with the token of the host it goes to, and reads its response. */
export type Ask = <T>(
  request: Omit<ApiRequest, 'headers'>,
  stop: RequestStop | undefined,
  read: (response: ApiResponse, write: Write) => Result<T, GithubFailure>,
) => Promise<Result<T, GithubFailure>>;

/**
 * Sends a request with the host's token. After a 401 it reads the token again once and
 * repeats the request; a second 401 leaves the host without a token until the client is
 * told to forget (card `gh-7`). Without a token nothing is sent (card `gh-8`). A cancelled
 * request ends at once, also while `gh` runs, which is left to end (card `gh-11`).
 * @param api - The host the request goes to; the token is that host's.
 * @param read - Reads a response, as for `sendOnce`.
 * @param onEnd - Called once for each request that was sent.
 * @returns What was read, or why there is nothing to read.
 */
export async function sendWithToken<T>(
  sender: Pick<Sender, 'closed' | 'send'>,
  tokens: TokenMemory,
  api: ApiHost,
  request: Omit<ApiRequest, 'headers'>,
  wanted: RequestStop | undefined,
  read: ReadResponse<T>,
  onEnd: (end: AnsweredEnd) => void,
): Promise<Result<T, GithubFailure>> {
  const send = (token: string) =>
    sendOnce(sender, token, request, wanted, read, onEnd);
  const stop = AbortSignal.any([sender.closed, ...stopSignals(wanted).before]);
  const first = await untilAborted(() => tokens.read(api), stop);
  if (!first.ok) {
    return first;
  }
  if (first.value === undefined) {
    return AUTH_REQUIRED;
  }
  const { token } = first.value;
  const answer = await send(token);
  if (answer !== undefined) {
    return answer;
  }
  const second = await untilAborted(() => tokens.renew(api, token), stop);
  if (!second.ok) {
    return second;
  }
  if (second.value === undefined) {
    return AUTH_REQUIRED;
  }
  const again = await send(second.value.token);
  if (again !== undefined) {
    return again;
  }
  await tokens.drop(api, second.value.token);
  return AUTH_REQUIRED;
}
