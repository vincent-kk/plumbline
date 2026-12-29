import type { Result } from '#core/tools/git';
import { NO_LIST } from '../../constants/servers';
import type { ModelFailure } from '../../types/textModel';
import type { Fields } from '../program/createLines';

/** Reads the list of an answer. One without a list is a failure, for it does not show that the key was taken. */
export const readList = ({
  data,
}: Fields): Result<readonly unknown[], ModelFailure> =>
  Array.isArray(data)
    ? { ok: true, value: data }
    : { ok: false, error: { kind: 'failed', words: NO_LIST } };
