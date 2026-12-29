import type { OperationName } from '@plumbline/core/features/graph/actions';
import {
  MENU,
  type MenuGroup,
  type TargetKind,
} from '#vscode/features/graph/view/constants/menu';
import type { MenuItem } from '#vscode/features/graph/view/types/menuItem';
import type {
  MenuNeeds,
  Target,
} from '#vscode/features/graph/view/types/menuNeeds';

const isOperation = (name: string): name is OperationName => name in MENU;
const OPERATIONS = Object.keys(MENU).filter(isOperation);

/**
 * Lists what can be done with something, from the table of all operations.
 * @returns Those of a group.
 * @param without - Those that git would refuse here.
 */
export const operationsOn = (
  kind: TargetKind,
  target: Target,
  { ask, current }: MenuNeeds,
  without: readonly OperationName[] = [],
): ((group: Exclude<MenuGroup, 'elsewhere'>) => readonly MenuItem[]) => {
  return (group) =>
    OPERATIONS.filter(
      (operation) =>
        MENU[operation].group === group &&
        MENU[operation].on.includes(kind) &&
        !without.includes(operation),
    ).map((operation) => {
      const { icon, name } = MENU[operation];
      return {
        // A function, since a name may hold what `replace` would take for a pattern.
        label: name.replace('{current}', () => current),
        ...(icon && { icon }),
        onPress: () => ask(operation, target),
      };
    });
};
