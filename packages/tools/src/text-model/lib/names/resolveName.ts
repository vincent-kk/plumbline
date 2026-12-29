import type { NameShape } from '../../types/nameShape';
import type { ModelChoice } from '../../types/textModel';
import { newestOf } from './newestOf';
import { readAsked } from './readAsked';

/**
 * Finds the model that a name in the settings stands for: `opus` is the newest one of that family, and `opus-5.5` that version.
 * @param shape - The form of the maker's names, by which a version is asked for that the list does not have.
 * @param models - Those that there are now.
 * @returns The whole name; what is no family of the list is given back as it is. It is never another model than the one asked for.
 */
export function resolveName(
  asked: string,
  shape: NameShape,
  models: readonly ModelChoice[],
): string {
  const read = readAsked(asked);
  if (read === undefined || models.some(({ name }) => name === asked)) {
    return asked;
  }
  const { family, version } = read;
  return (
    newestOf(models, read)?.name ??
    (version ? shape.write({ family, version }) : asked)
  );
}
