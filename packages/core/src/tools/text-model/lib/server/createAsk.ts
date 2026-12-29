import type { Result } from '#core/tools/git';
import { sendRequest } from '#core/tools/https-request';
import type { KeyOptions } from '../../types/keyOptions';
import type { Maker } from '../../types/maker';
import type { ModelFailure } from '../../types/textModel';
import { fieldsOf, type Fields } from '../program/createLines';
import { readAnswer } from './readAnswer';

/** One request. Without a body it is a `GET`. */
export interface ServerCall {
  readonly path: string;
  readonly body?: object;
  /** Aborts when the answer has taken too long. The pages of a list have one together. */
  readonly late: AbortSignal;
}

/** Asks the server once. It never rejects. */
export type AskServer = (
  call: ServerCall,
  signal: AbortSignal,
) => Promise<Result<Fields, ModelFailure>>;

const failure = (error: ModelFailure) => ({ ok: false, error }) as const;

/** What a header can hold after `Bearer`. */
const SENDABLE = /^[\x21-\x7e]+$/;

const LOCAL = 'http://127.0.0.1:';

/**
 * Creates the way to ask the server of a maker with the key of the user.
 * @param options - Its `server` has to be on this machine.
 */
export function createAsk(maker: Maker, options: KeyOptions): AskServer {
  const { key, server = maker.server } = options;
  return async ({ body, late, path }, signal) => {
    if (signal.aborted) {
      return failure({ kind: 'cancelled' });
    }
    if (server !== maker.server && !server.startsWith(LOCAL)) {
      return failure({ kind: 'unreachable', code: 'ERR_NOT_LOCAL' });
    }
    if (!SENDABLE.test(key)) {
      return failure({ kind: 'key-refused' });
    }
    try {
      const response = await sendRequest(
        {
          method: body === undefined ? 'GET' : 'POST',
          url: new URL(path, server),
          headers: {
            ...maker.headers,
            Authorization: `Bearer ${key}`,
            ...(body !== undefined && { 'Content-Type': 'application/json' }),
          },
          ...(body !== undefined && { body: JSON.stringify(body) }),
        },
        AbortSignal.any([signal, late]),
      );
      return readAnswer(response, maker, key);
    } catch (error) {
      if (signal.aborted) {
        return failure({ kind: 'cancelled' });
      }
      const { code } = fieldsOf(error);
      return failure(
        late.aborted
          ? { kind: 'no-answer' }
          : {
              kind: 'unreachable',
              // Its message can name an address and stays unread.
              code: typeof code === 'string' ? code : 'unknown',
            },
      );
    }
  };
}
