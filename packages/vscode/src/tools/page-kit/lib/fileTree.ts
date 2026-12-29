import { cleanText } from '@plumbline/core/tools/safe-text';
import type { FileNode, FilesView } from '../types/fileNode';

/** Makes a label of a name; one of line ends alone would leave the row empty. */
const labelOf = (name: string) => cleanText(name) || '?';

/** The first folder below these, or nothing for a file that stands there itself. */
const folderOf = (path: string, above: number) => {
  const end = path.indexOf('/', above);
  return end < 0 ? undefined : path.slice(above, end + 1);
};

/**
 * Groups files by folder, folders first and by name, or gives them one below the other as they come.
 * @param view - By folder, with one row for folders that hold nothing but one folder, when it is missing.
 * @param above - How many characters of the paths name the folders above these rows.
 */
export function fileTree<File extends { readonly path: string }>(
  files: readonly File[],
  view: FilesView = { isList: false, isCompact: true },
  above = 0,
): readonly FileNode<File>[] {
  if (view.isList) {
    return files.map((file) => {
      const end = file.path.lastIndexOf('/');
      const folder = cleanText(file.path.slice(0, Math.max(0, end)));
      return { name: labelOf(file.path.slice(end + 1)), file, folder };
    });
  }
  const here = files.filter(({ path }) => folderOf(path, above) === undefined);
  const folders = Map.groupBy(
    files.filter((file) => !here.includes(file)),
    ({ path }) => folderOf(path, above) ?? '',
  );
  const names = [...folders.keys()].sort();
  return [
    ...names.map((name): FileNode<File> => {
      const children = fileTree(
        folders.get(name) ?? [],
        view,
        above + name.length,
      );
      const own = labelOf(name.slice(0, -1));
      const [only] = children;
      return view.isCompact &&
        children.length === 1 &&
        only !== undefined &&
        'children' in only
        ? { name: `${own}/${only.name}`, children: only.children }
        : { name: own, children };
    }),
    ...here.map((file) => ({ name: labelOf(file.path.slice(above)), file })),
  ];
}
