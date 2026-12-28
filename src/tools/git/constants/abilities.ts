/**
 * What git does only from some release on that is later than the oldest accepted one. Whoever needs it asks `gitCan` by the
 * name of the ability, so that no other place compares a version.
 */
export const GIT_ABILITY = {
  /**
   * `log --follow` keeps a name of the file for each side of a merge. Before, it had one name for the whole history: what one
   * side did under the old name was missing once the other had renamed the file. No option tells of it.
   */
  followsEachSide: { major: 2, minor: 56, patch: 0 },
} as const;
