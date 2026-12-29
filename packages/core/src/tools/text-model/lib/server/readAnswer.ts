import type { Result } from '#core/tools/git';
import type { ApiResponse } from '#core/tools/https-request';
import { KEY_MASK } from '../../constants/servers';
import type { Maker } from '../../types/maker';
import type { ModelFailure } from '../../types/textModel';
import { fieldsOf, type Fields } from '../program/createLines';
import { wordsOf } from './wordsOf';

/** Hides the key in a value of an answer. */
const hider = (key: string) => (_name: string, value: unknown) =>
  typeof value === 'string' ? value.replaceAll(key, KEY_MASK) : value;

/** Reads the object of an answer, without the key; nothing when it is none. */
function objectIn(body: string, key: string): Fields | undefined {
  try {
    const value: unknown = JSON.parse(body, hider(key));
    return Array.isArray(value) ? undefined : fieldsOf(value);
  } catch {
    return undefined;
  }
}

/**
 * Reads an answer, whatever its status. A redirect is a failure like any other, so the key goes nowhere else.
 * @param key - The key that it was asked with. It is in nothing of what is returned.
 */
export function readAnswer(
  { body, status }: ApiResponse,
  { refusalOf }: Maker,
  key: string,
): Result<Fields, ModelFailure> {
  const answer = objectIn(body, key);
  if (status >= 200 && status < 300 && answer !== undefined) {
    return { ok: true, value: answer };
  }
  if (status === 401) {
    return { ok: false, error: { kind: 'key-refused' } };
  }
  const error = fieldsOf(answer?.error);
  const words = wordsOf(error.message) || `HTTP ${status}`;
  const isLimited = status === 402 || status === 429;
  const refusal = isLimited
    ? ({ kind: 'limited', words } as const)
    : refusalOf(status, error, words);
  return { ok: false, error: refusal ?? { kind: 'failed', words } };
}
