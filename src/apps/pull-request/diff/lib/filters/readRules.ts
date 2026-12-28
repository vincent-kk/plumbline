import { expandBraces } from './expandBraces';
import { toPathRules } from './toPathRules';

/** Begins a rule that takes files back in elsewhere, as in `.gitignore`; git's globs do not. */
const NEGATION = '!';

const isUnusable = (glob: string) =>
  glob.startsWith(NEGATION) || glob.includes('\0');

/**
 * Makes git's globs of the rules of a filter.
 * @param rules - Globs as the user wrote them; blank ones are ignored.
 * @returns The globs; `undefined` when git would never match one of the rules, or no process
 *   could receive it.
 */
export function readRules(
  rules: readonly string[],
): readonly string[] | undefined {
  const all: string[] = [];
  for (const rule of rules) {
    const globs = expandBraces(rule.trim());
    if (globs === undefined || globs.some(isUnusable)) {
      return undefined;
    }
    all.push(...globs.flatMap(toPathRules));
  }
  return all;
}
