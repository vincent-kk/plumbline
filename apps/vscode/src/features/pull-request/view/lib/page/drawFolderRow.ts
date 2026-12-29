import { element, icon } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { ListedFolder, ToldWith } from '../../types/listed';
import type { Reviewing } from '../../types/reviewing';
import { pathsBelow } from '../model/files/pathsBelow';
import { counted } from '../words/counted';
import { drawBox } from './drawBox';
import { tickBySpace } from './tickBySpace';

/**
 * Draws a folder, which tells how many of the files in sight below it were viewed. A press folds it, and a press on its box
 * marks those files.
 * @param told - What was told with its files. The model can know of others by the time that the row comes into sight.
 * @param depth - How many folders it is in.
 */
export function drawFolderRow(
  folder: ListedFolder,
  { model, redraw, say, shape }: Reviewing,
  { hasBoxes, head }: ToldWith,
  depth: number,
): HTMLElement {
  const { box, count, hidden, isViewed, name, path, read } = folder;
  const tick = () => {
    const paths = pathsBelow(folder);
    model.tick(paths, isViewed);
    say({ kind: 'tick', head, paths, isViewed });
    redraw();
  };
  const left = counted(hidden, ...TEXTS.leftAlone);
  const made = element(
    'div',
    {
      ...{ class: 'row folder', role: 'treeitem', title: path },
      onPress: () => {
        if (!shape.foldedFolders.delete(path)) {
          shape.foldedFolders.add(path);
        }
        redraw();
      },
    },
    icon(shape.foldedFolders.has(path) ? 'chevron-right' : 'chevron-down'),
    element('span', { class: 'cut' }, name),
    element(
      'span',
      { class: 'quiet end' },
      hasBoxes ? `${read} / ${count}` : String(count),
    ),
    ...(hasBoxes
      ? [drawBox(path, box, tick, hidden > 0 ? `. ${left}` : '')]
      : []),
  );
  if (hasBoxes) {
    tickBySpace(made, box, tick);
  }
  made.style.setProperty('--depth', String(depth));
  return made;
}
