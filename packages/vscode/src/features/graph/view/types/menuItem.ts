import type { IconName } from '#vscode/tools/page-kit';

/** One thing to do. */
export interface MenuEntry {
  readonly label: string;
  readonly icon?: IconName;
  /** Gives the menu that takes the place of this one, as that of a reference of a commit. */
  readonly opens?: () => readonly MenuItem[];
  readonly onPress?: () => void;
  /** It only says something and cannot be pressed. */
  readonly isNote?: true;
  /** Why it cannot be pressed now; it is dimmed then and stays within reach of the keys. */
  readonly why?: string;
  /** Whether it is on now, for one that is switched. */
  readonly isOn?: boolean;
  /** The menu stays open. */
  readonly stays?: true;
  /**
   * Called when it is drawn. What is given to `show` later takes its place in the same button, so that neither the others nor
   * the focus move.
   * @returns What ends it, for when the entry is seen no more.
   */
  readonly follows?: (show: (next: MenuEntry) => void) => () => void;
}

/** One thing to do, or a line between two groups. */
export type MenuItem = 'line' | MenuEntry;
