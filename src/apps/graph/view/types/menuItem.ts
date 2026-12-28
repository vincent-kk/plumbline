import type { IconName } from '@tools/page-kit';

/** One thing to do, or a line between two groups. */
export type MenuItem =
  | 'line'
  | {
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
    };
