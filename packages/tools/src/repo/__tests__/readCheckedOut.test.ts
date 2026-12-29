// filid:contract AC-repo-checked-out
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readCheckedOut } from '../lib/head/readCheckedOut';

describe.each(['files', 'reftable'] as const)(
  'what a worktree has checked out, with references in %s',
  (format) => {
    let repository: TestRepository;
    afterEach(() => repository?.dispose());
    const create = () =>
      TestRepository.create(format === 'files' ? {} : { refFormat: format });
    const read = async ({ root }: TestRepository) => {
      const found = await readCheckedOut(testRunner(), { root });
      return found.ok ? found.value : found;
    };

    it('is a branch, with the one that it follows when it follows one', async () => {
      repository = create();
      expect(await read(repository)).toBeUndefined();
      repository.write('a.txt', 'a\n');
      const first = repository.commit('first');
      expect(await read(repository)).toEqual({ kind: 'branch', name: 'main' });
      repository.run(['update-ref', 'refs/remotes/origin/feat/ü', first]);
      const add = ['remote', 'add', 'origin', '/nowhere'];
      repository.run(add);
      const track = ['switch', '-q', '-c', 'pr/7', '--track', 'origin/feat/ü'];
      repository.run(track);
      expect(await read(repository)).toEqual({
        ...{ kind: 'branch', name: 'pr/7' },
        follows: 'refs/remotes/origin/feat/ü',
      });
    });

    it('is a commit when HEAD is on no branch, also when one leads to that commit', async () => {
      repository = create();
      repository.write('a.txt', 'a\n');
      const id = repository.commit('first');
      repository.run(['switch', '-q', '--detach']);
      expect(await read(repository)).toEqual({ kind: 'commit', id });
    });

    it('is another one in each worktree', async () => {
      repository = create();
      repository.write('a.txt', 'a\n');
      repository.commit('first');
      const linked = repository.adopt('linked');
      const add = ['worktree', 'add', '-q', '-b', 'topic', linked.root];
      repository.run(add);
      expect(await read(linked)).toEqual({ kind: 'branch', name: 'topic' });
      expect(await read(repository)).toEqual({ kind: 'branch', name: 'main' });
    });

    it('is a failure where git cannot read it', async () => {
      repository = create();
      const root = repository.sibling('nothing');
      expect(await readCheckedOut(testRunner(), { root })).toMatchObject({
        ok: false,
      });
    });
  },
);
