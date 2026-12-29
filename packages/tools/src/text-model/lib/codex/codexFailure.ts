import { CODEX_LIMITED, CODEX_SIGNED_OUT } from '../../constants/codex';
import { WORDS_MAX } from '../../constants/limits';
import type { ModelFailure } from '../../types/textModel';
import { fieldsOf } from '../program/createLines';

/** Tells what an error of `codex` means. */
export function codexFailure(error: unknown): ModelFailure {
  const { codexErrorInfo: info, message } = fieldsOf(error);
  if (info === CODEX_SIGNED_OUT) {
    return { kind: 'signed-out' };
  }
  const words = (typeof message === 'string' ? message : '')
    .trim()
    .slice(0, WORDS_MAX);
  const isLimited = typeof info === 'string' && CODEX_LIMITED.test(info);
  return { kind: isLimited ? 'limited' : 'failed', words };
}
