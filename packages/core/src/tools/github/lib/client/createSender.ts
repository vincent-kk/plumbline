import { createSemaphore, type Result, type Semaphore } from '#core/tools/git';
import { HTTP_LIMITS } from '../../constants/api';
import type { GithubFailure, RequestEnd } from '../../types/pulls';

import { followRedirects } from '../http/followRedirects';
import type { RequestStop } from '../../types/requestStop';
import type { ApiRequest, ApiResponse } from '#core/tools/https-request';
import { createLeftRequests, type LeftRequests } from './createLeftRequests';
import { stopSignals } from './stopSignals';

/** What the sender knows of the end of a request: neither what it asked nor what its answer is worth. */
export type SentEnd = Pick<RequestEnd, 'durationMs' | 'status'>;

/** The requests of one client. */
export interface Sender {
  /**
   * Sends a request and reads the response, whatever its status.
   * @param onEnd - Called once with how it went.
   * @returns The response, or `cancelled`, or `failed` with a code when none came whole.
   */
  send(
    request: ApiRequest,
    stop?: RequestStop,
    onEnd?: (end: SentEnd) => void,
  ): Promise<Result<ApiResponse, GithubFailure>>;
  /** Aborts at `dispose`. */
  readonly closed: AbortSignal;
  /** Ends the requests still running or waiting, and refuses later ones. */
  dispose(): void;
}

/** The code of a network error; its message may name an address and stays unread. */
const codeOf = (error: unknown) =>
  error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : 'unknown';

/**
 * Creates the sender of a client (cards `gh-7`, `gh-11`). It holds the requests that run at
 * once to a limit per server itself, because VS Code may replace an agent and its limit. Those
 * nobody waits for hold only a part of it, so that a silent server keeps places for the user.
 */
export function createSender(): Sender {
  const closed = new AbortController();
  const servers = new Map<string, { slots: Semaphore; left: LeftRequests }>();
  const serverOf = (origin: string) => {
    const known = servers.get(origin) ?? {
      slots: createSemaphore(HTTP_LIMITS.atOnce),
      left: createLeftRequests(HTTP_LIMITS.leftAtOnce),
    };
    servers.set(origin, known);
    return known;
  };
  const attempt = async (
    request: ApiRequest,
    wanted: RequestStop | undefined,
  ): Promise<Result<ApiResponse, GithubFailure>> => {
    const { always, before, left } = stopSignals(wanted);
    const stop = AbortSignal.any([closed.signal, ...always]);
    const unsent = AbortSignal.any([closed.signal, ...before]);
    const server = serverOf(request.url.origin);
    const release = await server.slots.acquire(unsent);
    if (release === undefined || unsent.aborted) {
      release?.();
      return { ok: false, error: { kind: 'cancelled' } };
    }
    const timeout = AbortSignal.timeout(HTTP_LIMITS.timeoutMs);
    const { cut, end } = server.left.follow(left);
    try {
      const either = AbortSignal.any([stop, cut, timeout]);
      return { ok: true, value: await followRedirects(request, either) };
    } catch (error) {
      if (stop.aborted || cut.aborted) {
        return { ok: false, error: { kind: 'cancelled' } };
      }
      const reason = timeout.aborted ? 'ETIMEDOUT' : codeOf(error);
      return { ok: false, error: { kind: 'failed', reason } };
    } finally {
      end();
      release();
    }
  };
  return {
    send: async (request, stop, onEnd) => {
      const started = performance.now();
      const result = await attempt(request, stop);
      onEnd?.({
        durationMs: performance.now() - started,
        ...(result.ok ? { status: result.value.status } : {}),
      });
      return result;
    },
    closed: closed.signal,
    dispose: () => closed.abort(),
  };
}
