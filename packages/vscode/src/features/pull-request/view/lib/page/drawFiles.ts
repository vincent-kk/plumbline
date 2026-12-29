import { element } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { ToldWith } from '../../types/listed';
import type { Reviewing } from '../../types/reviewing';
import { listRows } from '../model/files/listRows';
import type { FillList } from './createRowsInSight';
import { drawFileRow } from './drawFileRow';
import { drawFolderRow } from './drawFolderRow';

/** Draws the files as a tree of their folders, as every view does, or as a list. */
export function drawFiles(reviewing: Reviewing, fill: FillList): HTMLElement {
  const { model, shape } = reviewing;
  const { files, hasBoxes, of } = model;
  const told: ToldWith = { hasBoxes, head: files?.head ?? '', of };
  const space = element('div', {
    ...{ class: 'tree', role: 'tree', label: TEXTS.changedFiles },
  });
  const rows = listRows(model.listed(), shape.foldedFolders);
  fill(
    'files',
    space,
    rows.map((row) => {
      const { item, level } = row;
      if ('children' in item) {
        return {
          ...{ ...row, key: `folder ${item.path}`, isPicked: false },
          draw: () => drawFolderRow(item, reviewing, told, level - 1),
        };
      }
      const { file } = item;
      const depth = model.view.isList ? undefined : level - 1;
      return {
        ...{ ...row, key: `${of} ${file.path}` },
        isPicked: model.isOpened(file.path),
        draw: () => drawFileRow(file, reviewing, told, depth),
      };
    }),
  );
  return space;
}
