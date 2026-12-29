import { cleanText } from '@plumbline/core/tools/safe-text';
import type {
  ListState,
  OpenState,
} from '#vscode/features/pull-request/host/types/review';
import type { ListShown } from '#vscode/features/pull-request/host/types/toPage';
import { aboutOf } from './aboutOf';
import { toldOf } from './toldOf';

function previewOf({ number, opened, problems }: OpenState, unsent: number) {
  if (opened !== undefined) {
    return aboutOf(opened, unsent);
  }
  return problems.opening === undefined
    ? { loading: number }
    : { number, told: toldOf(problems.opening) };
}

/**
 * Makes the first step: the list, and the pull request beside it when there is one.
 * @param unsentOf - How much waits to be sent for a pull request of the list, by `countUnsent`.
 * @param unsentOfOpen - The same for the one beside it, which can be of another repository.
 */
export function listShown(
  list: ListState,
  open: OpenState | undefined,
  unsentOf: (number: number) => number,
  unsentOfOpen: number,
): ListShown {
  const { counts, isLoading, kind, marks, next, place, problem } = list;
  const { state = 'open', whose } = kind ?? {};
  const told = problem && toldOf(problem);
  // What is missing here can be there in another repository of the window.
  const isElsewhere =
    told?.kind === 'note' && place === undefined && list.places.length > 0;
  return {
    ...{ state, isLoading, marks, hasMore: next !== undefined },
    ...(whose && { whose }),
    ...(counts && { counts }),
    ...(place && {
      repository: `${place.repository.owner}/${place.repository.repo}`,
    }),
    rows: list.pulls.map(({ author, number, title, updatedAt }) => ({
      ...{ number, state, updatedAt, title: cleanText(title) },
      unsent: unsentOf(number),
      ...(author !== undefined && { author: cleanText(author) }),
      ...list.reviews.get(number),
    })),
    ...(told && {
      told: isElsewhere ? { ...told, act: 'repository' as const } : told,
    }),
    ...(open && { preview: previewOf(open, unsentOfOpen) }),
  };
}
