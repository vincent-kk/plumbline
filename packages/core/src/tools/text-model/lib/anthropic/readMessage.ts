import type { Result } from '#core/tools/git';
import type { ModelFailure } from '../../types/textModel';
import { fieldsOf, type Fields } from '../program/createLines';
import { wordsOf } from '../server/wordsOf';

/** Reads the text of a message of Anthropic's server, without the thinking. Only a complete one counts. */
export function readMessage({
  content,
  stop_details: details,
  stop_reason: reason,
}: Fields): Result<string, ModelFailure> {
  if (reason !== 'end_turn') {
    const words =
      wordsOf(fieldsOf(details).explanation) ||
      wordsOf(`stop_reason: ${String(reason)}`);
    return { ok: false, error: { kind: 'failed', words } };
  }
  const texts = (Array.isArray(content) ? content : [])
    .map(fieldsOf)
    .filter(({ type }) => type === 'text')
    .map(({ text }) => (typeof text === 'string' ? text : ''));
  return { ok: true, value: texts.join('') };
}
