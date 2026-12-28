import { createHistory } from './createHistory';
import type { MadeUpRepository } from './madeUpRepository';

const DAY = 86_400;
const [ANN, BO, CHO] = ['Ann Example', 'Bo Sample', 'Cho Placeholder'];

/** The pull requests that were merged, with their commits, the oldest first. */
const MERGED = [
  [
    'fix/rounding',
    BO,
    'Round every lean alike',
    ['Round the lean to one digit'],
  ],
  [
    'feature/units',
    ANN,
    'Read measures in inches and feet',
    ['Read inches', 'Read feet', 'Tell the unit'],
  ],
  [
    'docs/manual',
    CHO,
    'Explain the measuring in the manual',
    ['Describe how a wall is measured'],
  ],
  [
    'feature/report',
    BO,
    '벽마다 보고서를 쓴다',
    ['Write a report', '보고서에 기울기를 적는다'],
  ],
  [
    'fix/negative-height',
    ANN,
    'Refuse measures that cannot be',
    ['Refuse a height below zero'],
  ],
  [
    'feature/camera',
    CHO,
    'Measure a wall from a photo',
    ['Read a photo', 'Find the edges', 'Speed it up'],
  ],
] as const;

/**
 * A repository as most are: one main line, short branches that come in by pull requests, and a
 * branch of one's own with some commits that are not pushed.
 */
export function usualRepository(nowSeconds: number): MadeUpRepository {
  const history = createHistory(nowSeconds - 400 * DAY);
  const { branch, commit, fork, merge, pull, remote, tag, tip } = history;
  const origin = (name: string) => ({ ref: `refs/remotes/origin/${name}` });
  commit('main', 'Describe a wall by three measures', BO);
  commit('main', 'Tell whether a wall stands true', CHO, 30);
  tag('v0.1.0', tip('main'));
  fork('old', 'main');
  commit('old', 'Try a spirit level instead', CHO, 4);
  remote('experiment/spirit-level', tip('old'));
  commit(
    'main',
    'Tell the tools which version of the compiler to use',
    BO,
    9150,
  );
  MERGED.forEach(([name, author, title, subjects], index) => {
    const number = 12 + index * 3;
    fork(name, 'main');
    subjects.forEach((subject) => commit(name, subject, author, 9));
    if (index % 2 === 1) {
      const id = commit('main', `Update the tools (#${number - 1})`, BO, 7);
      pull(id, { number: number - 1, state: 'merged' });
    }
    const subject = `Merge pull request #${number} from example/${name}`;
    const merged = merge('main', name, subject, ANN, 20);
    pull(merged, { number, state: 'merged', title });
    if (index === 2) {
      tag('v0.2.0', tip('main'));
    }
  });
  fork('ladders', 'main');
  commit('ladders', 'Lean a ladder against the wall', CHO, 20);
  branch('try/ladders', tip('ladders'));
  fork('doors', 'main');
  commit('doors', 'Measure doors as well as walls', ANN, 40);
  pull(tip('doors'), { number: 34, state: 'open' });
  remote('feature/doors', tip('doors'));
  const news = commit('main', 'Read the measures of a laser (#33)', BO, 11);
  pull(news, { number: 33, state: 'merged' });
  fork('windows', 'main');
  commit('windows', 'Measure windows', CHO, 16);
  commit('windows', '창틀의 기울기를 잰다', CHO, 6);
  branch('feature/windows', tip('windows'), {
    upstream: origin('feature/windows'),
    otherWorktree: '/work/plumb-windows',
  });
  remote('feature/windows', tip('windows'));
  history.stash('WIP on feature/doors: the frame of a door', tip('doors'), ANN);
  commit('doors', 'Tell a door from a wall by its hinges', ANN, 5);
  commit('main', 'Name the wall in every message', BO, 8);
  commit('doors', 'Test doors that stand open', ANN, 9);
  branch('main', news, { upstream: origin('main') });
  remote('main', tip('main'));
  branch('feature/doors', tip('doors'), { upstream: origin('feature/doors') });
  return {
    name: 'plumb',
    ...history.take('feature/doors'),
    changes: { changed: 3, untracked: 1, conflicted: 0 },
    distance: { ahead: 2, behind: 0 },
  };
}
