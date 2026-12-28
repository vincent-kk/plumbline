import { describe, it } from 'vitest';
import { ABILITIES, hasAbility, type AbilityName } from './abilities';
import { leaveOut } from './leaveOut';

/**
 * Gives the `it` and `describe` for tests that cannot hold on every system. This is the only way to leave a test out: it asks
 * for what the test needs and not for the name of a system, and the run tells the reason.
 * @param names - What the tests need. Where the system lacks one of them, they are left out.
 */
export function needs(...names: readonly AbilityName[]): {
  readonly describe: typeof describe.skip;
  readonly it: typeof it.skip;
} {
  const missing = names.find((name) => !hasAbility(name));
  if (missing === undefined) {
    return { describe, it };
  }
  const { lack } = ABILITIES[missing];
  return {
    describe: leaveOut(describe.skip, lack),
    it: leaveOut(it.skip, lack),
  };
}
