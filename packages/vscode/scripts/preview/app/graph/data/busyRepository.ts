import { createHistory } from './createHistory';
import type { MadeUpRepository } from './madeUpRepository';

const DAY = 86_400;
const PEOPLE = ['Ann Example', 'Bo Sample', 'Cho Placeholder', 'Dee Mock'];
const VERBS = ['Measure', 'Draw', 'Test', 'Name', 'Move', 'Speed up', 'Check'];
const THINGS = [
  'the roof',
  'a wall',
  'the stairs',
  'every door',
  'the report',
  'the camera',
  '창틀',
  'the units',
];

/** How the made-up work goes. */
export interface Habits {
  readonly name: string;
  readonly commits: number;
  /** The lines of work beside the main one at any time. */
  readonly beside: number;
  /** How often a line takes in another one, from 0 to 1. */
  readonly crosses: number;
  /** The branches that stay without being merged. */
  readonly left: number;
}

/** A sequence that looks random and is the same in every build. */
function sequence(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

/** A repository of several people, by their habits. */
export function busyRepository(
  { beside, commits, crosses, left, name }: Habits,
  nowSeconds: number,
): MadeUpRepository {
  const next = sequence(commits + beside);
  const one = (of: readonly string[]) =>
    of[Math.floor(next() * of.length)] ?? '';
  const hours = Math.min(6, (140 * 24) / commits);
  const history = createHistory(nowSeconds - commits * hours * 3600 - DAY / 4);
  const { branch, commit, fork, merge, pull, remote, tag, tip } = history;
  const subject = () => `${one(VERBS)} ${one(THINGS)}`;
  const open: string[] = [];
  let made = 0;
  let begun = 0;
  const add = (line: string, title = subject()) => {
    made += 1;
    return commit(line, title, one(PEOPLE), hours);
  };
  add('main', 'Begin');
  while (made < commits) {
    if (open.length < beside) {
      begun += 1;
      const line = `work/${begun}`;
      fork(line, next() < 0.8 || open.length === 0 ? 'main' : one(open));
      add(line);
      open.push(line);
    } else if (next() < crosses) {
      const [into, from] = [one(open), next() < 0.5 ? 'main' : one(open)];
      if (into !== from) {
        made += 1;
        merge(into, from, `Merge ${from} into ${into}`, one(PEOPLE), hours);
      }
    } else if (next() < 0.25 && open.length > left) {
      const line = open.splice(Math.floor(next() * open.length), 1)[0] ?? '';
      made += 1;
      const title = `Merge pull request #${begun + 100} from example/${line}`;
      const id = merge('main', line, title, one(PEOPLE), hours);
      pull(id, { number: begun + 100, state: 'merged' });
    } else {
      add(open.length === 0 || next() < 0.15 ? 'main' : one(open));
    }
    if (made % 97 === 0) {
      tag(`v1.${Math.floor(made / 97)}.0`, tip('main'));
    }
  }
  open.forEach((line, index) => {
    const full = `${one(['feature', 'fix', 'docs'])}/${line.slice(5)}-${one(THINGS).split(' ').at(-1)}`;
    if (index % 3 !== 0) {
      branch(full, tip(line));
    }
    if (index % 3 !== 1) {
      remote(full, tip(line));
    }
  });
  branch('main', tip('main'));
  remote('main', tip('main'));
  return {
    name,
    ...history.take('main'),
    changes: { changed: 0, untracked: 0, conflicted: 0 },
  };
}
