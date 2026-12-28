import type { MenuItem } from '@apps/graph/view/types/menuItem';
import type { MenuNeeds } from '@apps/graph/view/types/menuNeeds';
import { operationsOn } from './operationsOn';

/** Makes the menu of the row above the commits. */
export const changesMenu = (needs: MenuNeeds): readonly MenuItem[] =>
  operationsOn('changes', { commit: '', ref: '', remote: '' }, needs)('itself');
