import type { FileNode } from '#vscode/tools/page-kit';
import type { Listed } from '#vscode/features/pull-request/view/types/listed';
import type { FileRow } from '#vscode/features/pull-request/view/types/told';
import { folderState, type Tally } from './folderState';

/** Counts the hidden files below each folder that has any, by the path of the folder. */
const countHidden = (hidden: readonly FileRow[]) => {
  const below = new Map<string, number>();
  for (const { path } of hidden) {
    for (
      let end = path.indexOf('/');
      end >= 0;
      end = path.indexOf('/', end + 1)
    ) {
      const folder = path.slice(0, end);
      below.set(folder, (below.get(folder) ?? 0) + 1);
    }
  }
  return below;
};

/**
 * Counts the files of each folder in one pass from the bottom to the top, so that the time it takes grows with the files
 * alone and not with the folders above them.
 * @param nodes - The files in sight by their folders.
 * @param hidden - The other ones.
 */
export function listFolders(
  nodes: readonly FileNode<FileRow>[],
  hidden: readonly FileRow[],
  isRead: (file: FileRow) => boolean,
): readonly Listed[] {
  const hiddenBelow = countHidden(hidden);
  const list = (
    node: FileNode<FileRow>,
    above: string,
  ): { readonly item: Listed; readonly tally: Tally } => {
    if (!('children' in node)) {
      const { file } = node;
      const read = isRead(file) ? 1 : 0;
      const known = file.viewed === 'unknown' ? read : 1;
      return { item: { file }, tally: { count: 1, known, read } };
    }
    const path = `${above}${node.name}`;
    const children = [];
    const tally = { count: 0, known: 0, read: 0 };
    for (const one of node.children) {
      const { item, tally: its } = list(one, `${path}/`);
      children.push(item);
      tally.count += its.count;
      tally.known += its.known;
      tally.read += its.read;
    }
    const item = {
      ...{ name: node.name, path, children, count: tally.count },
      hidden: hiddenBelow.get(path) ?? 0,
      ...folderState(tally),
    };
    return { item, tally };
  };
  return nodes.map((node) => list(node, '').item);
}
