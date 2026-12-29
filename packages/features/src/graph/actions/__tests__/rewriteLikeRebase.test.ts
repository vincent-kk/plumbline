// filid:contract AC-graph-actions-rewrite-like-rebase
import * as fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

/** Numbers that look random and are the same in every run. */
const numbersFrom = (seed: number) => {
  let state = seed;
  return (below: number) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * below);
  };
};
const COMMITS = 6;
const FILES = ['a.txt', 'b.txt', 'c.txt'];

describe('a rewrite', () => {
  let repository: TestRepository;
  afterEach(() => repository.dispose());

  /** A history whose commits change lines of a few files, so that some depend on others. */
  const history = (next: (below: number) => number) => {
    repository = TestRepository.create();
    const lines = new Map(
      FILES.map((file) => [
        file,
        Array.from({ length: 12 }, (_, at) => `${at}`),
      ]),
    );
    const save = () =>
      lines.forEach((all, file) =>
        repository.write(file, `${all.join('\n')}\n`),
      );
    save();
    repository.commit('Start');
    return Array.from({ length: COMMITS }, (_, at) => {
      const all = lines.get(FILES[next(FILES.length)] ?? '') ?? [];
      all[next(12)] = `changed by ${at}`;
      save();
      repository.write(`own-${at}.txt`, `${at}`);
      return repository.commit(`Commit ${at}`);
    });
  };
  /** Puts the commits in another order and joins some neighbours that are in their own order. */
  const planOfAll = (
    ids: readonly string[],
    next: (below: number) => number,
  ) => {
    const order = [...ids];
    for (let swaps = 1 + next(3); swaps > 0; swaps--) {
      const at = next(order.length - 1);
      const [one = '', other = ''] = order.slice(at, at + 2);
      order.splice(at, 2, other, one);
    }
    const groups: string[][] = [];
    for (const id of order) {
      const last = groups.at(-1);
      const canJoin =
        last !== undefined && ids.indexOf(last.at(-1) ?? '') < ids.indexOf(id);
      if (canJoin && next(3) === 0) {
        last.push(id);
      } else {
        groups.push([id]);
      }
    }
    return {
      groups: groups.map((commits, at) => ({
        commits,
        message: `Group ${at}`,
      })),
    };
  };

  it.each([1, 2, 3, 4, 5, 6])(
    'gives what git rebase gives for the same plan, in histories from %i',
    async (seed) => {
      const next = numbersFrom(seed * 7919);
      let done = 0;
      for (let round = 0; round < 6; round++) {
        const ids = history(next);
        const plan = planOfAll(ids, next);
        const tip = repository.head();
        const todo = plan.groups.flatMap(({ commits, message }) => [
          ...commits.map((id, at) => `${at === 0 ? 'pick' : 'fixup'} ${id}`),
          ...(commits.length > 1
            ? [`exec git commit -q --amend -m '${message}'`]
            : []),
        ]);
        const file = repository.sibling('todo');
        fs.writeFileSync(file, `${todo.join('\n')}\n`);
        const env = { GIT_SEQUENCE_EDITOR: `cp '${file}'`, GIT_EDITOR: ':' };
        const rebase = ['rebase', '-q', '-i', '--empty=drop', '--root'];
        repository.run(['checkout', '-q', '-b', 'theirs']);
        const from = `${ids[0]}~1`;
        const words = [...rebase.slice(0, 4), from];
        const theirs = repository.run(words, { allowFail: true, env });
        const wanted = theirs.code === 0 && repository.text(shown);
        const isSame =
          repository.run(['diff', '--quiet', tip], { allowFail: true }).code ===
          0;
        repository.run(['rebase', '--abort'], { allowFail: true });
        repository.run(['checkout', '-q', '-f', 'main']);
        const { actions, worktree } = actionsFixture(repository);
        const read = await actions.preview(worktree, 'rewrite', { plan });
        if (!read.ok || read.value.kind === 'refused') {
          expect(read).toMatchObject({ value: { reason: 'nothing-to-do' } });
        } else {
          const answer = await actions.run(read.value, {}).answer;
          if (theirs.code === 0 && isSame) {
            expect(answer.kind).toBe('done');
            expect(repository.text(shown)).toBe(wanted);
            done += 1;
          } else {
            expect(answer).toMatchObject({ kind: 'refused' });
            expect(repository.head()).toBe(tip);
          }
        }
        repository.dispose();
      }
      expect(done).toBeGreaterThan(0);
    },
    180_000,
  );
});

/** The files, the author and the message of every commit. */
const shown = ['log', '--format=%T %an %ae %at%n%B'];
