import type { GitRunner } from '#core/tools/git';

/**
 * Makes a runner say that its git is of another version, so that a test takes the way of that version with whichever git
 * there is.
 * @param version - Such as `2.50.0`.
 */
export const ofVersion = (runner: GitRunner, version: string): GitRunner => ({
  ...runner,
  version: async () => ({ ok: true, value: version }),
});
