// filid:contract AC-repo-user
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readUser } from '../lib/user/readUser';

describe('readUser on real git', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
  });
  afterEach(() => repository.dispose());
  const read = () => readUser(testRunner(), { root: repository.root });

  it('reads the name and the email of the worktree, the last of each', async () => {
    repository.run(['config', 'user.email', 'Me@Example.invalid']);
    repository.run(['config', 'user.name', 'An older name']);
    repository.run(['config', '--add', 'user.name', ' 홍 길동 ']);
    expect(await read()).toEqual({
      ok: true,
      value: { name: '홍 길동', email: 'Me@Example.invalid' },
    });
  });

  it('leaves out what is unset or empty', async () => {
    expect(await read()).toEqual({ ok: true, value: {} });
    repository.run(['config', 'user.name', '']);
    repository.run(['config', 'user.email', 'me@example.invalid']);
    expect(await read()).toEqual({
      ok: true,
      value: { email: 'me@example.invalid' },
    });
  });
});
