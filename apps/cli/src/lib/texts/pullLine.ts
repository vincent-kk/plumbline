import { cleanText } from '@plumbline/tools/safe-text';
import type { PullAnswer, ToldPull } from '../../types/answers';

/** Why nothing better is known, by `why` of the answer. */
const REASONS: Readonly<Record<NonNullable<PullAnswer['why']>, string>> = {
  'auth-required': 'GitHub needs a sign-in that may see the repository',
  'git-failed': 'git gave no answer',
  'history-cut':
    'the history of this clone ends there, and the lines can be older',
  'host-undecided':
    'its remote names neither github.com nor a server with a known sign-in of gh; it may be an alias of SSH',
  'looking-up': 'the lookup did not end',
  'no-github-remote': 'there is no remote that can be on GitHub',
  'not-looked-up': 'GitHub was not asked',
  'not-on-remote': 'it is on no remote',
  'remote-undecided': 'several remotes have it',
  unreachable: 'GitHub cannot be reached, or its limit is used up',
  'unsupported-host':
    'its remote is not on github.com, and no sign-in of gh to its server is known',
};

const told = ({ number, state, title, url }: ToldPull) =>
  [
    `#${number}`,
    ...(title === undefined ? [] : [cleanText(title)]),
    ...(state === undefined ? [] : [`(${state})`]),
    ...(url === undefined ? [] : [url]),
  ].join(' ');

/** Tells in one line what is known of a pull request. Titles are texts of others and lose what could steer a terminal. */
export function pullLine({
  certainty,
  others = [],
  pull,
  why,
}: PullAnswer): string {
  const reason = why === undefined ? '' : `: ${REASONS[why]}`;
  if (pull === undefined) {
    return certainty === 'none'
      ? 'no pull request'
      : `pull request unknown${reason}`;
  }
  return [
    told(pull),
    ...(certainty === 'unconfirmed'
      ? [`[from the local history${reason}]`]
      : []),
    ...(others.length > 0 ? [`[also ${others.map(told).join(', ')}]`] : []),
  ].join(' ');
}
