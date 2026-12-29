// filid:contract AC-graph-host-choices
import { describe, expect, it } from 'vitest';
import { FIRST_COLUMNS, FIRST_FILTERS } from '../constants/choices';
import { createChoices } from '../lib/session/createChoices';

describe('what the user chose about graphs', () => {
  const setUp = () => {
    const stored = new Map<string, unknown>();
    const store = {
      get: (key: string) => stored.get(key),
      // What is kept is written into a file, as VS Code does.
      update: async (key: string, value: unknown) =>
        void stored.set(key, JSON.parse(JSON.stringify(value))),
    };
    return { stored, choices: createChoices(store) };
  };
  const after = (inactiveDays: number) => ({ ...FIRST_FILTERS, inactiveDays });

  it('is kept for each of the last fifty repositories', () => {
    const { choices, stored } = setUp();
    for (let at = 1; at <= 50; at++) {
      choices.keepFilters(`/${at}/.git`, after(at));
    }
    // This one is used again, so that another one is the oldest.
    choices.keepFilters('/1/.git', after(100));
    choices.keepFilters('/51/.git', after(51));
    choices.keepFilters('/40/.git', after(33));
    const days = (at: number) => choices.filters(`/${at}/.git`).inactiveDays;
    expect([1, 2, 3, 40, 51].map(days)).toEqual([100, 90, 3, 33, 51]);
    expect([...stored.values()]).toEqual([
      expect.objectContaining({ length: 50 }),
    ]);
  });

  it('is what a new one begins with when something else was stored', () => {
    const { choices, stored } = setUp();
    expect(choices.columns()).toEqual(FIRST_COLUMNS);
    // A version before this one had a column of pull requests.
    const own = { date: true, author: false, commit: true, dateWidth: 180 };
    const before = { ...own, pull: false, pullWidth: 90 };
    stored.set('plumbline.graph.columns', before);
    expect(choices.columns()).toEqual(own);
    choices.keepColumns({ ...FIRST_COLUMNS, date: false });
    expect(choices.columns()).toEqual({ ...FIRST_COLUMNS, date: false });
    const wide = { ...FIRST_COLUMNS, dateWidth: 180, authorWidth: 90 };
    choices.keepColumns(wide);
    expect(choices.columns()).toEqual(wide);
    const [name = ''] = stored.keys();
    // A version before this one kept the width of the titles.
    stored.set(name, { ...wide, titleWidth: 800 });
    expect(choices.columns()).toEqual(wide);
    for (const other of [
      null,
      'x',
      { date: 'yes', author: true, commit: true },
    ]) {
      stored.set(name, other);
      expect(choices.columns()).toEqual(FIRST_COLUMNS);
    }
    choices.keepFilters('/a/.git', after(7));
    const filters = [...stored.keys()].find((one) => one !== name) ?? '';
    const good = ['/a/.git', after(7)];
    const bad = [7, null, [], [3, after(8)], ['/b/.git', { inactiveDays: 0 }]];
    stored.set(filters, [...bad, good]);
    expect(choices.filters('/a/.git')).toEqual(after(7));
    expect(choices.filters('/b/.git')).toEqual(FIRST_FILTERS);
    // What is no choice of anybody goes with the next one.
    choices.keepFilters('/c/.git', after(9));
    expect(stored.get(filters)).toEqual([good, ['/c/.git', after(9)]]);
    stored.set(filters, 'x');
    expect(choices.filters('/a/.git')).toEqual(FIRST_FILTERS);
  });
});
