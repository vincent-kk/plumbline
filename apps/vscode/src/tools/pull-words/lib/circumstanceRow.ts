import type { Circumstance, PullTrace } from '@plumbline/tools/pr-trace';
import type { PullRow } from '#vscode/tools/pull-words/types/pullRow';
import { PULL_TEXT } from '#vscode/tools/pull-words/constants/pullText';
import { formatClock } from '#vscode/tools/time-words';

/** The circumstances whose line names the host they are about. */
const ABOUT_A_HOST: readonly Circumstance[] = [
  'auth-required',
  'host-undecided',
  'unsupported-host',
];

/**
 * Makes the line of a circumstance: with the host it is about, the setting that settles it,
 * or the time GitHub's limit ends, and whether the answer beside it is an old one.
 * @param trace - What the line is about. Without its host, `unsupported-host` is that no remote on GitHub has the commit.
 * @param authSource - Where the sign-in came from that may not see the repository, when there is one.
 */
export function circumstanceRow(
  {
    host,
    isStored,
    limitedUntil,
  }: Pick<PullTrace, 'host' | 'limitedUntil'> &
    Partial<Pick<PullTrace, 'isStored'>>,
  circumstance: Circumstance,
  timeZone?: string,
  authSource?: 'gh' | 'vscode',
): PullRow {
  const pull = PULL_TEXT;
  const stored =
    circumstance === 'unreachable' && isStored ? pull.stored.text : '';
  const join = (...parts: string[]) =>
    parts.filter((part) => part !== '').join(pull.separator);
  if (limitedUntil !== undefined) {
    const end = formatClock(limitedUntil, timeZone);
    return { ...pull.limited, detail: join(`${pull.until} ${end}`, stored) };
  }
  if (circumstance === 'unsupported-host' && host === undefined) {
    return pull.noGithubRemote;
  }
  const settings: Partial<Record<Circumstance, string>> = pull.settings;
  const setting = settings[circumstance];
  const about = [
    ABOUT_A_HOST.includes(circumstance) ? host : undefined,
    setting === undefined ? undefined : `${pull.settle} ${setting}`,
  ]
    .filter((part) => part !== undefined)
    .join(pull.separator);
  const detail = join(about, stored);
  return {
    ...pull.circumstances[circumstance],
    ...(circumstance === 'auth-required' &&
      authSource && { text: pull.noAccess[authSource] }),
    ...(detail === '' ? {} : { detail }),
  };
}
