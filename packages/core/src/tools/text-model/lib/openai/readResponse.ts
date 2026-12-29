import type { Result } from '#core/tools/git';
import type { ModelFailure } from '../../types/textModel';
import { fieldsOf, type Fields } from '../program/createLines';
import { wordsOf } from '../server/wordsOf';

/** Gives the objects of a list, which can be anything. */
const listOf = (value: unknown) =>
  (Array.isArray(value) ? value : []).map(fieldsOf);

/**
 * Reads the last message of a response of OpenAI's server; what comes before it is said on the way there.
 * @returns Its text, or why there is no whole one.
 */
export function readResponse({
  error,
  incomplete_details: incomplete,
  output,
  status,
}: Fields): Result<string, ModelFailure> {
  const said = listOf(output).filter(({ type }) => type === 'message');
  const parts = listOf(said.at(-1)?.content);
  const refusal = parts.find(({ type }) => type === 'refusal');
  if (status !== 'completed' || refusal !== undefined) {
    const words =
      [
        ...[refusal?.refusal, fieldsOf(error).message],
        fieldsOf(incomplete).reason,
      ]
        .map(wordsOf)
        .find((one) => one !== '') ?? wordsOf(`status: ${String(status)}`);
    return { ok: false, error: { kind: 'failed', words } };
  }
  const texts = parts
    .filter(({ type }) => type === 'output_text')
    .map(({ text }) => (typeof text === 'string' ? text : ''));
  return { ok: true, value: texts.join('') };
}
