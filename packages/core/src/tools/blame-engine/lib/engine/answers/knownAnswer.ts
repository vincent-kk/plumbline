import type { Result } from '#core/tools/git';
import type { BlameOptions } from '#core/tools/blame-engine/types/blameSettings';
import type { BlameAnswer } from '#core/tools/blame-engine/types/fileBlame';
import { ignoreFileUseOf } from './ignoreFileUseOf';

/**
 * Answers with a table that is known without a blame.
 * @param options - Those that the table was looked up with.
 */
export const knownAnswer = (
  known: Pick<BlameAnswer, 'blame' | 'key' | 'source'>,
  options: BlameOptions,
): Extract<Result<BlameAnswer, never>, { readonly ok: true }> => ({
  ok: true,
  value: { ...known, ...ignoreFileUseOf(options) },
});
