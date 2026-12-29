import type { MenuItem } from '#vscode/features/graph/view/types/menuItem';
import type { MenuNeeds } from '#vscode/features/graph/view/types/menuNeeds';
import { operationsOn } from './operationsOn';

/** Makes the menu of the row above the commits. */
export const changesMenu = (needs: MenuNeeds): readonly MenuItem[] =>
  operationsOn('changes', { commit: '', ref: '', remote: '' }, needs)('itself');
