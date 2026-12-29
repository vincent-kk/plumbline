import type { HostMessage, ListedFile } from '#vscode/features/graph/host';
import { fileTree } from '#vscode/tools/page-kit';
import { element, icon, lineCounts } from '#vscode/tools/page-kit/elements';
import { FILE_KIND, FILE_KINDS, UNCOUNTED } from '#vscode/tools/commit-facts';

type Node = ReturnType<typeof fileTree<ListedFile>>[number];

/** How files are shown and what their rows do. */
export interface FileRowsNeeds {
  readonly view: Extract<
    HostMessage,
    { readonly kind: 'files-view' }
  >['filesView'];
  /** The folders whose files are hidden, by their paths with a slash at the end. */
  readonly folded: ReadonlySet<string>;
  /** Called with such a path when the folder is to be folded, or unfolded again. */
  readonly onFold: (folder: string) => void;
  /** Called with the place of a file in the list. */
  readonly onPress: (at: number) => void;
  /**
   * Called with it and where its menu is put, also for a press on a file that has nothing to compare, as a
   * submodule.
   */
  readonly onMenu: (at: number, made: HTMLElement) => void;
}

/** Draws changed files by folder or as a list, as the side bar shows them. */
export function fileRows(
  files: readonly ListedFile[],
  { folded, onFold, onMenu, onPress, view }: FileRowsNeeds,
): readonly HTMLElement[] {
  const places = new Map(files.map(({ path }, at) => [path, at]));
  const drawFolder = (name: string, path: string) => {
    const isFolded = folded.has(path);
    const made = element(
      'button',
      { class: 'folder', title: path, onPress: () => onFold(path) },
      icon(isFolded ? 'chevron-right' : 'chevron-down'),
      icon(isFolded ? 'folder' : 'folder-opened'),
      element('span', { class: 'name' }, name),
    );
    made.setAttribute('aria-expanded', String(!isFolded));
    made.addEventListener('keydown', ({ key }) => {
      if (key === (isFolded ? 'ArrowRight' : 'ArrowLeft')) {
        onFold(path);
      }
    });
    return made;
  };
  const draw = (node: Node, above: string, depth: number): HTMLElement[] => {
    if ('children' in node) {
      const path = `${above}${node.name}/`;
      const folder = drawFolder(node.name, path);
      folder.style.paddingLeft = `${2 + depth * 12}px`;
      folder.dataset.path = path;
      return [
        folder,
        ...(folded.has(path)
          ? []
          : node.children.flatMap((one) => draw(one, path, depth + 1))),
      ];
    }
    const { additions, deletions, isUncounted, path, status } = node.file;
    const at = places.get(path) ?? -1;
    const letter = FILE_KIND[status];
    const { word } = FILE_KINDS[letter];
    const made: HTMLElement = element(
      'button',
      {
        ...{ class: 'file', label: `${path}, ${word}` },
        title: isUncounted ? `${path}\n${UNCOUNTED}` : path,
        onPress: () => (files[at]?.canCompare ? onPress(at) : onMenu(at, made)),
      },
      icon('file'),
      element('span', { class: `name ${letter}` }, node.name),
      ...(node.folder
        ? [element('span', { class: 'place quiet' }, node.folder)]
        : []),
      lineCounts(additions, deletions),
      element('span', { class: `letter ${letter}` }, letter),
    );
    made.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      onMenu(at, made);
    });
    made.addEventListener('keydown', ({ key, shiftKey }) => {
      // macOS has no key that sends the event for a menu.
      if (key === 'F10' && shiftKey) {
        onMenu(at, made);
      }
    });
    // In the tree its icon stands where that of a folder beside it does, behind the room of the arrow.
    made.style.paddingLeft = `${(view.isList ? 8 : 20) + depth * 12}px`;
    // By this it is found again; its title can say more.
    made.dataset.path = path;
    return [made];
  };
  return fileTree(files, view).flatMap((node) => draw(node, '', 0));
}
