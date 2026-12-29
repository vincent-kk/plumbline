// filid:contract AC-repo-head
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readHead } from '../lib/head/readHead';

describe('readHead on real git', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  it('reads the commit of HEAD, also when HEAD is detached', async () => {
    repository = TestRepository.create();
    repository.write('a.txt', 'a\n');
    const first = repository.commit('first');
    repository.write('a.txt', 'b\n');
    repository.commit('second');
    expect(await readHead(testRunner(), { root: repository.root })).toEqual({
      ok: true,
      value: repository.head(),
    });
    repository.run(['checkout', '-q', '--detach', first]);
    expect(await readHead(testRunner(), { root: repository.root })).toEqual({
      ok: true,
      value: first,
    });
  });

  it('has no commit for an unborn branch', async () => {
    repository = TestRepository.create();
    expect(await readHead(testRunner(), { root: repository.root })).toEqual({
      ok: true,
      value: undefined,
    });
  });
});
