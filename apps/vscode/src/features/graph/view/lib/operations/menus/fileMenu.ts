import type { ListedFile } from '#vscode/features/graph/host';
import { BAR_WORDS } from '#vscode/features/graph/view/constants/barWords';
import type { MenuItem } from '#vscode/features/graph/view/types/menuItem';

/** What can be done with a changed file, by the names of the message to the host. */
export type FileAct = 'open-change' | 'open-file' | 'copy-path';

/** Gives the menu of a changed file. A submodule has no text to open. */
export const fileMenu = (
  { canCompare, status }: Pick<ListedFile, 'canCompare' | 'status'>,
  onAct: (act: FileAct) => void,
): readonly MenuItem[] => [
  ...(canCompare
    ? [
        {
          ...{ label: BAR_WORDS.openChange, icon: 'git-compare' as const },
          onPress: () => onAct('open-change'),
        },
        {
          label:
            status === 'deleted'
              ? BAR_WORDS.openFileBefore
              : BAR_WORDS.openFile,
          onPress: () => onAct('open-file'),
        },
      ]
    : []),
  {
    ...{ label: BAR_WORDS.copyPath, icon: 'copy' as const },
    onPress: () => onAct('copy-path'),
  },
];
