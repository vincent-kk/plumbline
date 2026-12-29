import { isRefName } from '#core/tools/git';

/**
 * Reads the name of a branch from a server's answer. It becomes a part of an argument of git, so only a name that
 * git allows is one.
 */
export const readBranchName = (name: unknown): string | undefined =>
  typeof name === 'string' && isRefName(name) ? name : undefined;
