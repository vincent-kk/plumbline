import * as vscode from 'vscode';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { REVIEW_TEXT } from '../../constants/presentation';
import type { Place } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import type { PullList } from '../state/createPullList';
import { findWorktree } from '../state/findWorktree';
import { tellUser } from '../tellUser';
import { toldOf } from '../view/shown/toldOf';
import { choosePlace } from './choosePlace';
import { resolveEntry } from './resolveEntry';

/** The ways to a pull request that do not begin in the view. */
export interface Entries {
  /** Asks for a number or an address and opens that pull request. */
  ask(): Promise<void>;
  /** Opens the pull request whose page has this address, for a worktree. */
  openPage(worktree: RepoWorktree, url: string): Promise<void>;
}

/**
 * Creates them. What stands in the way is told in a message, since the view may not be in sight.
 * @param open - Shows a pull request once it is known where it is.
 */
export function createEntries(
  deps: Pick<ReviewDependencies, 'currentWorktree' | 'readPullUrl'>,
  { placesOf }: Pick<PullList, 'placesOf'>,
  open: (place: Place, number: number) => Promise<void>,
): Entries {
  const openEntry: Entries['openPage'] = async (worktree, text) => {
    const { places, problem, ...found } = await placesOf(worktree);
    if (problem?.kind === 'git' || problem?.kind === 'unexpected') {
      tellUser(toldOf(problem).text);
      return;
    }
    const entry = resolveEntry(deps, text, { ...found, places });
    if ('message' in entry) {
      tellUser(entry.message);
      return;
    }
    const isUndecided = !('place' in entry) && places.length > 0;
    const chosen = isUndecided ? await choosePlace(places) : undefined;
    const place = 'place' in entry ? entry.place : chosen;
    if (place !== undefined) {
      await open(place, entry.number);
    } else if (places.length === 0 && problem !== undefined) {
      tellUser(toldOf(problem).text);
    }
  };
  return {
    openPage: openEntry,
    ask: async () => {
      const text = await vscode.window.showInputBox({
        prompt: REVIEW_TEXT.entry.prompt,
        placeHolder: REVIEW_TEXT.entry.placeholder,
      });
      if (text === undefined) {
        return;
      }
      const worktree = await findWorktree(deps);
      if ('problem' in worktree) {
        tellUser(toldOf(worktree.problem).text);
        return;
      }
      await openEntry(worktree, text);
    },
  };
}
