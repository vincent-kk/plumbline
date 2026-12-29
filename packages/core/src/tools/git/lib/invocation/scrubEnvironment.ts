import { envName, systemKind, type SystemKind } from '#core/tools/platform';
import {
  GIT_VARIABLE_PREFIX,
  PASSED_GIT_VARIABLES,
  PINNED_VARIABLES,
  REMOVED_LOCALE_VARIABLES,
} from '../../constants/pinnedEnvironment';

/**
 * Builds the environment for git processes (card `git-3`): every `GIT_*` variable is
 * removed except the three that choose configuration files, `LANG` and `LANGUAGE` are
 * removed, and the pinned variables are set. An allow list rather than a removal list,
 * because inherited variables missing from a removal list changed the results.
 *
 * @param inherited - The environment to start from, such as `process.env`.
 * @param kind - Windows takes a name in small letters for the same, and so does git there: `git_dir` would lead every call
 *   into another repository.
 * @returns A new object; `inherited` is not modified.
 */
export function scrubEnvironment(
  inherited: Readonly<Record<string, string | undefined>>,
  kind: SystemKind = systemKind(),
): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const [name, value] of Object.entries(inherited)) {
    const known = envName(name, kind);
    const removedGit =
      known.startsWith(GIT_VARIABLE_PREFIX) &&
      !PASSED_GIT_VARIABLES.includes(known);
    if (
      value !== undefined &&
      !removedGit &&
      !REMOVED_LOCALE_VARIABLES.includes(known) &&
      !(known in PINNED_VARIABLES)
    ) {
      kept[name] = value;
    }
  }
  return { ...kept, ...PINNED_VARIABLES };
}
