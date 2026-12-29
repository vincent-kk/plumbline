import type { Result } from '#core/tools/git';
import { API_HEADERS } from '../../constants/api';
import type { GithubFailure, RequestEnd } from '../../types/pulls';
import type { RequestStop } from '../../types/requestStop';
import type { ApiRequest, ApiResponse } from '#core/tools/https-request';
import type { SentEnd, Sender } from './createSender';

/** What the log is told of one request, once its response has been read. */
export type AnsweredEnd = Omit<RequestEnd, 'question'>;

/**
 * Sends a further request with the token of an answer, once: that token is not read again when it is refused, since
 * another one can be of another account. Nothing stops it.
 */
export type SendSame = <T>(
  request: Omit<ApiRequest, 'headers'>,
  read: ReadResponse<T>,
  onEnd: (end: AnsweredEnd) => void,
) => Promise<Result<T, GithubFailure>>;

/** Reads what a response is worth, whatever its status but the one that refuses a token. */
export type ReadResponse<T> = (
  response: ApiResponse,
  sendSame: SendSame,
) => Result<T, GithubFailure>;

export const AUTH_REQUIRED = {
  ok: false,
  error: { kind: 'auth-required' },
} as const;

/** The status by which GitHub refuses a token. */
const UNAUTHORIZED = 401;

/**
 * Sends a request with a token and reads its response, of which nothing is trusted. A value in it can be such that no
 * text can be made of it, and the lookup and the log need an end then too.
 * @param read - Its failure is that of the request, in the log too: a page of a proxy and a refusal in a good answer have
 *   the status of a success.
 * @returns What was read, or nothing when the token was refused.
 */
export async function sendOnce<T>(
  sender: Pick<Sender, 'send'>,
  token: string,
  request: Omit<ApiRequest, 'headers'>,
  wanted: RequestStop | undefined,
  read: ReadResponse<T>,
  onEnd: (end: AnsweredEnd) => void,
): Promise<Result<T, GithubFailure> | undefined> {
  const sendSame: SendSame = async (next, readNext, onNextEnd) =>
    (await sendOnce(sender, token, next, undefined, readNext, onNextEnd)) ??
    AUTH_REQUIRED;
  const readWhole = (response: ApiResponse): Result<T, GithubFailure> => {
    try {
      return read(response, sendSame);
    } catch {
      return { ok: false, error: { kind: 'failed', reason: 'malformed' } };
    }
  };
  let end: SentEnd = { durationMs: 0 };
  const headers = { ...API_HEADERS, Authorization: `Bearer ${token}` };
  const answer = await sender.send(
    { ...request, headers },
    wanted,
    (one) => (end = one),
  );
  const isRefused = answer.ok && answer.value.status === UNAUTHORIZED;
  const found = !answer.ok
    ? answer
    : isRefused
      ? AUTH_REQUIRED
      : readWhole(answer.value);
  onEnd({ ...end, ...(!found.ok && { failure: found.error.kind }) });
  return isRefused ? undefined : found;
}
