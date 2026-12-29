import {
  ASKPASS_VARIABLES,
  COMMIT_VARIABLES,
  COUNTED_SETTING,
  EDITOR_ASKPASS_VARIABLE,
  EDITOR_VARIABLE_PREFIX,
  FROM_GIT_VARIABLES,
  NO_WAITING,
  REPOSITORY_VARIABLES,
} from '#core/tools/git/constants/writeEnvironment';
import { envName, type SystemKind } from '#core/tools/platform';
import { isEditorAskpass } from './isEditorAskpass';

const isRemoved = (name: string, isFromGit: boolean) =>
  (isFromGit && COMMIT_VARIABLES.includes(name)) ||
  REPOSITORY_VARIABLES.includes(name) ||
  COUNTED_SETTING.test(name) ||
  name.startsWith(EDITOR_VARIABLE_PREFIX);

/**
 * Builds the environment of the calls that change a repository: that of the user, without what
 * leads git to another repository and without the password program of VS Code. That one asks the
 * window whose terminal it came from; when the window is gone, it answers with an empty name and
 * password, which git sends to the server. When a git started the editor for a commit, what it
 * said of that commit is left out too.
 * @param inherited - The environment to start from, such as `process.env`.
 * @param kind - Windows does not tell capital letters in names apart.
 */
export function writeEnvironment(
  inherited: Readonly<Record<string, string | undefined>>,
  kind: SystemKind,
): Record<string, string> {
  const entries = Object.entries(inherited).map(
    ([name, value]) => [name, envName(name, kind), value] as const,
  );
  const main = entries.find(([, name]) => name === EDITOR_ASKPASS_VARIABLE);
  const isFromGit = entries.some(([, name]) =>
    FROM_GIT_VARIABLES.includes(name),
  );
  const kept = entries.flatMap(([name, known, value]) => {
    const isEditors =
      ASKPASS_VARIABLES.includes(known) &&
      isEditorAskpass(value ?? '', main?.[2]);
    const isSet = known in NO_WAITING;
    return value === undefined ||
      isEditors ||
      isSet ||
      isRemoved(known, isFromGit)
      ? []
      : [[name, value] as const];
  });
  return { ...Object.fromEntries(kept), ...NO_WAITING };
}
