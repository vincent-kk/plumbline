import type { EndableOperation } from '@plumbline/core/features/graph/actions';
import type {
  GraphChanges,
  GraphOperation,
} from '@plumbline/core/features/graph/data';
import type { Standing } from '#vscode/features/graph/view/types/standing';
import { counted } from '../../words/counted';

/** Stays until git is not in the middle of it any more. */
const LASTS = { tone: 'attention', canClose: false } as const;

/** What the graph has no command for that ends it. */
const ONLY_TERMINAL: Readonly<
  Record<Exclude<GraphOperation, EndableOperation>, string>
> = { am: 'applying patches', bisect: 'a bisect' };

const isOnlyForTerminal = (
  operation: GraphOperation,
): operation is keyof typeof ONLY_TERMINAL =>
  Object.hasOwn(ONLY_TERMINAL, operation);

/** Tells what git is in the middle of, with buttons only for what they can end. */
export function pendingStanding({
  conflicted,
  isSeveral,
  operation,
}: GraphChanges): readonly Standing[] {
  const inConflict = `${counted(conflicted, 'file is', 'files are')} in conflict`;
  if (operation === undefined) {
    // A stash leaves them so. There is nothing to abort or to go on with.
    return conflicted > 0
      ? [{ ...LASTS, text: inConflict, acts: ['resolve'] }]
      : [];
  }
  if (isOnlyForTerminal(operation)) {
    const what = ONLY_TERMINAL[operation];
    const text = `git is in the middle of ${what}, which only a terminal can end`;
    return [{ ...LASTS, text, acts: [] }];
  }
  const waits = `The ${operation} waits`;
  // `--continue` can leave out one of several and say nothing of it.
  const rest = isSeveral
    ? `. It has several commits, so go on in a terminal with git ${operation} --continue`
    : '';
  if (conflicted > 0) {
    const text = `${waits}: ${inConflict}${rest}`;
    return [{ ...LASTS, text, acts: ['resolve', 'abort'] }];
  }
  return isSeveral
    ? [{ ...LASTS, text: waits + rest, acts: ['abort'] }]
    : [
        {
          ...LASTS,
          text: `${waits} to be continued`,
          acts: ['continue', 'abort'],
        },
      ];
}
