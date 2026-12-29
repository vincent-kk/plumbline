import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
} from '#core/tools/git';
import { PROMISOR_CONFIG_PATTERN, type RepoWorktree } from '#core/tools/repo';

const LINE = /^remote\.(.+)\.(promisor|partialclonefilter) (.*)$/;
const SAFE_NAME = /^[A-Za-z0-9._/][A-Za-z0-9._/-]*$/;
/** The `remote.<name>` key that holds a partial clone's filter. */
const FILTER_KEY = 'partialclonefilter';

/**
 * Reads the promisor remote of a partial clone and its filter (card `bl-10`), with the
 * `config --get-regexp` form of the detection. A name that could pass as an option is
 * refused.
 * @returns The first remote that has either setting, or `undefined` when none has a
 *   usable name; the failure of the configuration read.
 */
export async function readPromisorRemote(
  runner: GitRunner,
  wt: RepoWorktree,
  signal?: AbortSignal,
): Promise<
  Result<{ remote: string; filter: string | undefined } | undefined, GitError>
> {
  const read = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.config,
      GIT_OPTION.configGetRegexp,
      PROMISOR_CONFIG_PATTERN,
    ],
    {
      background: true,
      signal,
    },
  );
  if (!read.ok) {
    return read;
  }
  const found = Buffer.from(read.value)
    .toString()
    .split('\n')
    .flatMap((line) => {
      const match = LINE.exec(line);
      return match === null
        ? []
        : [{ remote: match[1]!, key: match[2]!, value: match[3]! }];
    });
  const remote = found.find((entry) => SAFE_NAME.test(entry.remote))?.remote;
  const filter = found.find(
    (entry) => entry.remote === remote && entry.key === FILTER_KEY,
  )?.value;
  return {
    ok: true,
    value: remote === undefined ? undefined : { remote, filter },
  };
}
