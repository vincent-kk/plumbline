import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  isNo,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';

/** Makes `config --get-regexp` print keys without values: a value may hold a secret. */
const NAME_ONLY = '--name-only';

/** The keys that give a remote its address. */
const URL_KEYS = '^remote\\..*\\.url$';

/** The remote's name inside such a key; it may hold dots. */
const REMOTE_OF_KEY = /^remote\.(.+)\.url$/;

/**
 * Lists the names of the remotes that have an address, as a background call.
 * @returns The names in the order of the configuration, each once; empty without remotes.
 */
export async function listRemotes(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<readonly string[], GitError>> {
  const keys = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.config,
      GIT_OPTION.configGetRegexp,
      GIT_OPTION.nulTerminated,
      NAME_ONLY,
      URL_KEYS,
    ],
    { background: true, signal },
  );
  if (!keys.ok) {
    return isNo(keys.error) ? { ok: true, value: [] } : keys;
  }
  const names = Buffer.from(keys.value)
    .toString()
    .split('\0')
    .flatMap((key) => REMOTE_OF_KEY.exec(key)?.[1] ?? []);
  return { ok: true, value: [...new Set(names)] };
}
