import { GIT_ABILITY } from '../../constants/abilities';
import type { GitRunner } from '../../types/gitRunner';
import { isAtLeast } from './isAtLeast';
import { parseGitVersion } from './parseGitVersion';

/**
 * Tells whether the installed git has an ability. The runner knows its version already, so this starts no git but the first time.
 * @returns True also when the version cannot be read: what git itself answers is then all there is.
 */
export async function gitCan(
  runner: Pick<GitRunner, 'version'>,
  ability: keyof typeof GIT_ABILITY,
): Promise<boolean> {
  const read = await runner.version();
  const version = read.ok
    ? parseGitVersion(`git version ${read.value}`)
    : undefined;
  return version === undefined || isAtLeast(version, GIT_ABILITY[ability]);
}
