import type { RewritePlan } from '../../types/rewritePlan';

/** Writes a plan as groups of commits; more than one in a group are joined. */
export const planOf = (...groups: (readonly string[])[]): RewritePlan => ({
  groups: groups.map((commits) => ({ commits })),
});
