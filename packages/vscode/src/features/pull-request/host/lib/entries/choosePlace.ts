import * as vscode from 'vscode';
import { REVIEW_TEXT } from '../../constants/presentation';
import type { Place } from '../../types/review';

/**
 * Lets the user choose one of several repositories; `undefined` when they chose none. Those of several worktrees are
 * told apart by the names of their folders, since two clones have the same remotes.
 */
export async function choosePlace(
  places: readonly Place[],
): Promise<Place | undefined> {
  const roots = new Set(places.map(({ worktree }) => worktree.root));
  const items = places.map((place) => {
    const { remote, repository, worktree } = place;
    const folder = worktree.root.split(/[\\/]/).at(-1);
    return {
      label: `${repository.owner}/${repository.repo}`,
      description:
        roots.size > 1 ? [remote, folder].join(REVIEW_TEXT.separator) : remote,
      place,
    };
  });
  const chosen = await vscode.window.showQuickPick(items, {
    placeHolder: REVIEW_TEXT.choosePlaceholder,
  });
  return chosen?.place;
}
