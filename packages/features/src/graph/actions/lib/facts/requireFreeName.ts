import { isNewRefName } from '@plumbline/tools/git';
import { refuse } from '../engine/refuse';

/** `a` and `a/b` cannot both be names, since git keeps them as a file and a folder. */
const isInTheWay = (one: string, other: string) =>
  one === other || one.startsWith(`${other}/`) || other.startsWith(`${one}/`);

/**
 * Refuses a name that git does not take, or that is in the way of another.
 * @param taken - The names of the same kind that are there.
 */
export function requireFreeName(
  name: string,
  taken: readonly { readonly name: string }[],
): void {
  if (!isNewRefName(name)) {
    refuse('invalid-name');
  }
  if (taken.some((other) => isInTheWay(name, other.name))) {
    refuse('name-taken');
  }
}
