// filid:contract AC-graph-view-more
import type { GraphColumns, GraphForm } from '@apps/graph/host';
import { describe, expect, it } from 'vitest';
import { viewMenu } from '../lib/operations/menus/viewMenu';
import type { MenuItem } from '../types/menuItem';

const COLUMNS: GraphColumns = {
  ...{ date: true, author: false, commit: true, pull: true },
  dateWidth: 180,
};
const FORM: GraphForm = {
  ...{ order: 'date', firstParentOnly: false, hidesTags: true },
  ...{ hidesStashes: false, onlyBranches: ['refs/heads/x'], hiddenRemotes: [] },
};
const told: (GraphColumns | Partial<GraphForm>)[] = [];
const itemsOf = (isPicking: boolean) =>
  viewMenu(COLUMNS, FORM, isPicking, {
    onColumns: (columns) => void told.push(columns),
    onForm: (form) => void told.push(form),
  }).filter((item): item is Exclude<MenuItem, 'line'> => item !== 'line');
const items = itemsOf(false);

describe('the menu of the view', () => {
  it('shows what is on, one order among them', () => {
    const on = items.filter(({ isOn }) => isOn).map(({ label }) => label);
    expect(on).toEqual([
      ...['Date Column', 'Commit Column', 'State Column'],
      ...['Order by Commit Date', 'Hide Tags'],
    ]);
  });

  it('rests only what does nothing while picked branches are shown, and says why', () => {
    const resting = itemsOf(true).filter(({ why }) => why !== undefined);
    expect(resting.map(({ label, onPress }) => [label, onPress])).toEqual([
      ['Hide Stashes', undefined],
    ]);
    expect(resting[0]?.why).toMatch(/^Only the branches you picked are shown/);
    expect(items.some(({ why }) => why !== undefined)).toBe(false);
  });

  it('changes one thing with each press, and says nothing of the rest of the form', () => {
    items.forEach(({ onPress }) => onPress?.());
    expect(told).toEqual([
      { ...COLUMNS, date: false },
      { ...COLUMNS, author: true },
      { ...COLUMNS, commit: false },
      { ...COLUMNS, pull: false },
      { order: 'date' },
      { order: 'author-date' },
      { order: 'topology' },
      { firstParentOnly: true },
      { hidesTags: false },
      { hidesStashes: true },
    ]);
  });
});
