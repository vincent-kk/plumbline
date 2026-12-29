import { PART_OF_FIELD } from '#core/tools/github/constants/openedPull';
import type { PullPart } from '#core/tools/github/types/openedPull';
import type { QueryAnswer } from '../../client/askQuery';

/**
 * Tells which parts of a question the server does not know. It refuses the whole question then, and names each field.
 * @returns Nothing when it refused it for anything else too.
 */
export function missingParts({
  errors,
}: QueryAnswer): readonly PullPart[] | undefined {
  if (!Array.isArray(errors) || errors.length === 0) {
    return undefined;
  }
  const parts = errors.map(
    (error: { extensions?: { code?: unknown; fieldName?: unknown } } | null) =>
      error?.extensions?.code === 'undefinedField'
        ? PART_OF_FIELD.get(error.extensions.fieldName)
        : undefined,
  );
  const known = parts.filter((part) => part !== undefined);
  return known.length === parts.length ? [...new Set(known)] : undefined;
}
