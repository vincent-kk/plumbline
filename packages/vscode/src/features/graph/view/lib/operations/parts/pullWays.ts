import type { Operations } from '@plumbline/core/features/graph/actions';
import type { PageChoices } from '#vscode/features/graph/host';
import { quoted } from '#vscode/features/graph/view/lib/words/quoted';
import type { Option } from '#vscode/features/graph/view/types/confirmation';

type Facts = Operations['pull']['facts'];
type Choice = PageChoices['pull'];

/** What decides how both sides are joined: a setting of the user, or else the user. */
interface Ways {
  readonly changes: readonly string[];
  readonly options: readonly Option<Choice>[];
}

/** Says which setting decides how a pull joins both sides, or asks when none does. */
export function pullWays({
  ahead,
  behind,
  head,
  needsWay,
  settings,
}: Facts): Ways {
  const { fastForward, followsSeveral, rebase, rebaseFrom } = settings;
  const isOfBranch = rebaseFrom === 'branch' && head.kind === 'branch';
  const name = isOfBranch ? `branch.${quoted(head.name)}` : 'pull';
  const told = [
    ...(rebase === undefined ? [] : [`${name}.rebase = ${quoted(rebase)}`]),
    ...(fastForward === undefined ? [] : [`pull.ff = ${quoted(fastForward)}`]),
  ];
  if (followsSeveral) {
    return {
      changes: ['The branch follows several, which only a terminal can join'],
      options: [],
    };
  }
  if (!needsWay || (told.length > 0 && ahead === 0)) {
    return {
      changes: [`Your setting decides how both are joined: ${told.join(', ')}`],
      options: [],
    };
  }
  if (ahead === 0) {
    return { changes: [], options: [] };
  }
  // The remote may have more than was fetched last, so the way can matter after the fetch.
  const isNeeded = behind > 0;
  const way = (value: 'merge' | 'rebase', label: string): Option<Choice> => ({
    ...{ group: 'way', choice: { way: value }, label },
    ...(isNeeded && { isNeeded }),
  });
  return {
    changes: [
      // One that lets git join nothing by itself leaves it to the user.
      ...(told.length > 0
        ? [`Your setting joins nothing by itself: ${told.join(', ')}`]
        : []),
      ...(isNeeded ? [] : ['Choose how to join them if new commits come']),
    ],
    options: [way('merge', 'Merge both'), way('rebase', 'Put yours on top')],
  };
}
