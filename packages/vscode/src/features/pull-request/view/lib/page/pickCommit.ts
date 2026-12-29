import type { Reviewing } from '../../types/reviewing';

/** Shows the files of a commit, or of all changes when the id is empty, and asks the host for them. Nothing is done for one that is gone. */
export function pickCommit(
  id: string,
  { model, redraw, say, shape }: Reviewing,
): void {
  // It can have gone from the branch while the button on it was held down.
  if (id !== '' && !model.pull?.commits.some((one) => one.id === id)) {
    return;
  }
  model.pick(id);
  shape.foldedFolders.clear();
  say({ kind: 'commit', id });
  redraw();
  document
    .querySelector('.commit.picked')
    ?.scrollIntoView({ block: 'nearest' });
}
