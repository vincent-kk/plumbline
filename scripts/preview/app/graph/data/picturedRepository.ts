import { DOORS } from '../../review/data/doors';
import { CAST } from '../../world/cast';
import { createHistory } from './createHistory';
import type { MadeUpCommit, MadeUpRepository } from './madeUpRepository';

const DAY = 86_400;
const [ANN, BO, CHO] = ['Ann Example', 'Bo Sample', 'Cho Placeholder'];
const { heavy, low, measured, mend, worst } = CAST;

/** The commits that the file, the hover and the pull request of the pictures show too, so that their ids are the same. */
const SHOWN = [
  ...[heavy, low, measured, mend, worst].map(({ commit, summary }) => [
    summary,
    commit,
  ]),
  ...DOORS.commits.map(({ id, title }) => [title, id]),
];

/** What the messages say below their titles; the others have a title alone. */
const BODIES: Readonly<Record<string, string>> = {
  'Find the hinges of an open door':
    'A door that stands open shows its hinges on the other side, so a search on the left alone found none. Both sides are looked at now.\n\nPart of #41.',
};

/** What the commits changed that a picture opens, as its other scenes show it. */
const FILES: Readonly<Record<string, MadeUpCommit['files']>> = {
  'Find the hinges of an open door': [
    ['src/doors/Door.ts', 'added'],
    ['src/doors/hinge.test.ts', 'modified'],
    ['src/doors/hinge.ts', 'modified'],
  ],
};

/**
 * The repository of the pictures of the page in the marketplace: the one whose files, commits and pull request their
 * other scenes show, with a few branches at work at the same time.
 */
export function picturedRepository(nowSeconds: number): MadeUpRepository {
  let last = 120;
  const history = createHistory(
    nowSeconds - last * DAY,
    Object.fromEntries(SHOWN),
  );
  const { branch, commit, fork, merge, pull, remote, tag, tip } = history;
  /** The hours from the commit before to one that is as many days old. */
  const since = (daysOld: number) => {
    const hours = (last - daysOld) * 24;
    last = daysOld;
    return hours;
  };
  const origin = (name: string) => ({ ref: `refs/remotes/origin/${name}` });
  const squashed = (title: string, author: string, days: number) => {
    const id = commit('main', title, author, since(days));
    const number = Number(/#(\d+)/.exec(title)?.[1]);
    pull(id, { number, state: 'merged', title: title.replace(/ \(.+/, '') });
  };
  const merged = (
    name: string,
    number: number,
    title: string,
    author: string,
    days: number,
  ) => {
    const subject = `Merge pull request #${number} from example/${name}`;
    const id = merge('main', name, subject, author, since(days));
    pull(id, { number, state: 'merged', title });
  };
  squashed(mend.summary, ANN, 120);
  squashed(worst.summary, BO, 40);
  tag('v0.2.0', tip('main'));
  fork('feature/units', 'main');
  commit('feature/units', 'Read inches', BO, since(16));
  commit('feature/units', 'Read feet', BO, since(15));
  fork('docs/manual', 'main');
  commit('docs/manual', 'Draw how a wall is measured', CHO, since(14));
  commit('feature/units', 'Tell the unit in every report', BO, since(13));
  squashed(heavy.summary, CHO, 12);
  merged('feature/units', 32, 'Read measures in inches and feet', ANN, 9);
  fork('feature/photo', 'main');
  commit('feature/photo', 'Read a wall from a photo', CHO, since(8));
  merged('docs/manual', 33, 'Explain the measuring in the manual', BO, 7);
  tag('v0.3.0', tip('main'));
  commit('feature/photo', 'Find the edges of the wall', CHO, since(5));
  squashed(measured.summary, ANN, 3);
  fork('feature/doors', 'main');
  for (const { author, days, title } of [...DOORS.commits].reverse()) {
    const name = author === 'bo-sample' ? BO : ANN;
    commit('feature/doors', title, name, since(days - 0.1 * (4 - days)));
  }
  pull(tip('feature/doors'), { number: 41, state: 'open' });
  commit('feature/photo', 'Tell a shadow from an edge', CHO, since(0.5));
  fork('fix/low-walls', 'main');
  commit('fix/low-walls', low.summary, ANN, since(0.125));
  pull(tip('fix/low-walls'), { number: 42, state: 'open' });
  remote('feature/doors', tip('feature/doors'));
  for (const name of ['main', 'feature/photo', 'fix/low-walls']) {
    remote(name, tip(name));
    branch(name, tip(name), { upstream: origin(name) });
  }
  const { commits, ...rest } = history.take('fix/low-walls');
  return {
    name: 'plumb',
    ...rest,
    commits: commits.map((one) => {
      const files = FILES[one.subject];
      const body = BODIES[one.subject] ?? '';
      return { ...one, body, ...(files && { files }) };
    }),
    changes: { changed: 2, untracked: 0, conflicted: 0 },
  };
}
