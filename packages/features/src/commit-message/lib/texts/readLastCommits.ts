import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';
import { COMMITS } from '../../constants/limits';
import { hideSecrets } from './hideSecrets';

/** A line that names a person with an address, such as `Reported by: Ann <ann@example.org>` or `Acked-by: bo@example.org`. */
const PERSON = /^(?:[\w-]+(?: [\w-]+)*:[^\n]*<[^\n<>]*@|[\w-]+-by:[^\n]*@)/i;

const withoutPeople = (text: string) =>
  text
    .split('\n')
    .filter((line) => !PERSON.test(line))
    .join('\n')
    .trim();

/** Reads the texts of the last commits that are no merges, the newest one first. */
export async function readLastCommits(
  runner: GitRunner,
  wt: Worktree,
  signal: AbortSignal,
): Promise<Result<readonly string[], GitError>> {
  const args = [
    ...[GIT_SUBCOMMAND.log, `-${COMMITS.count}`, '--no-merges'],
    ...[GIT_OPTION.nulTerminated, '--format=%B', GIT_OPTION.encodingUtf8],
    ...[GIT_OPTION.noShowSignature, 'HEAD', GIT_OPTION.beforePaths],
  ];
  const read = await runner.run(wt, args, { signal });
  if (!read.ok) {
    return read;
  }
  const texts = Buffer.from(read.value).toString('utf8').split('\0');
  const value = texts
    .map((text) => hideSecrets(withoutPeople(text)))
    .filter((text) => text !== '')
    .map((text) => text.slice(0, COMMITS.characters));
  return { ok: true, value };
}
