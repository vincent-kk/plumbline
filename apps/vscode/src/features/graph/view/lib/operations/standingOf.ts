import type {
  GraphChanges,
  GraphRefs,
} from '@plumbline/core/features/graph/data';
import type { GraphState, HostMessage } from '#vscode/features/graph/host';
import { GIT_UNUSABLE } from '@plumbline/core/tools/git/constants/unusableGit';
import { BAR_WORDS } from '../../constants/barWords';
import type { Standing } from '../../types/standing';
import { pendingStanding } from './standing/pendingStanding';
import { counted } from '../words/counted';
import { named } from '../words/named';

/** How many references are named before the rest is only counted. */
const NAMED = 2;

const lacking = ({ unreadable }: Pick<GraphRefs, 'unreadable'>): Standing[] => {
  if (unreadable.length === 0) {
    return [];
  }
  const names = unreadable.slice(0, NAMED).map(named).join(', ');
  const rest = unreadable.length > NAMED ? '…' : '';
  const text = `git could not read ${counted(unreadable.length, 'reference')}: ${names}${rest}`;
  return [{ tone: 'attention', text, acts: [], canClose: true }];
};

const { missing, old } = GIT_UNUSABLE;
/** Where git itself is the reason, in the words of the status bar. */
const GIT_REASONS: Partial<
  Record<NonNullable<GraphState['error']>, typeof missing | typeof old>
> = { 'git-missing': missing, 'version-unsupported': old };

/** Says why something could not be read: git itself, or only that it was so. */
const whyUnread = (error: GraphState['error'], other: string): string => {
  const why = error && GIT_REASONS[error];
  return why ? `${why.text}. ${why.tooltip}` : other;
};

/** Which repository of the window is shown, and why another one may be missing. */
type Unfound = Pick<
  Extract<HostMessage, { readonly kind: 'opened' }>,
  'place' | 'unfound'
>;

/**
 * Lists what is to be told of the repository as long as it is so.
 * @param opened - As the host told it with the repositories.
 */
export function standingOf(
  changes: GraphChanges,
  refs: Pick<GraphRefs, 'unreadable'> | undefined,
  state: GraphState | undefined,
  opened: Unfound = {},
): readonly Standing[] {
  const plain = (
    isSo: boolean | undefined,
    given: Omit<Standing, 'canClose'>,
  ): Standing[] => (isSo ? [{ ...given, canClose: true }] : []);
  const { place, unfound } = opened;
  const isAlone = place === undefined;
  return [
    ...plain(unfound !== undefined, {
      ...{ tone: isAlone ? 'failed' : 'attention', acts: [] },
      text: whyUnread(
        unfound,
        isAlone ? BAR_WORDS.noneFound : BAR_WORDS.notAllFound,
      ),
    }),
    ...pendingStanding(changes),
    ...plain(state?.reading === 'failed', {
      ...{
        tone: 'failed',
        text: whyUnread(state?.error, BAR_WORDS.readFailed),
        acts: [],
      },
    }),
    ...lacking(refs ?? { unreadable: [] }),
    ...plain(state?.isWatchLost, {
      ...{ tone: 'attention', text: BAR_WORDS.watchLost, acts: [] },
    }),
    ...plain(state?.isUnindexed, {
      ...{ tone: 'done', text: BAR_WORDS.unindexed, acts: ['optimize'] },
    }),
  ];
}
