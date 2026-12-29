// filid:contract AC-git-status-form
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { GIT_STATUS } from '../constants/statusForm';
import { buildInvocation } from '../lib/invocation/buildInvocation';

describe('a status', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', 'one\n');
    repository.commit('One');
  });
  afterEach(() => repository.dispose());

  it('leaves the index as it was when only the time of a file changed', async () => {
    const index = path.join(repository.root, '.git/index');
    const before = fs.readFileSync(index);
    fs.utimesSync(path.join(repository.root, 'a.txt'), 1, 1);
    const runner = testRunner();
    const read = await runner.run(repository, ['status', ...GIT_STATUS]);
    expect(read.ok && Buffer.from(read.value).toString()).not.toContain(
      'a.txt',
    );
    expect(fs.readFileSync(index).equals(before)).toBe(true);
    // git would write it without the environment of this layer.
    repository.run(['status'], { env: { GIT_OPTIONAL_LOCKS: '1' } });
    expect(fs.readFileSync(index).equals(before)).toBe(false);
  });

  it.each([
    ['no option', []],
    ['one option too few', GIT_STATUS.slice(1)],
    ['one option too many', [...GIT_STATUS, '--ignored']],
    ['another order', [...GIT_STATUS].reverse()],
    ['a path', [...GIT_STATUS, '--', 'a.txt']],
    ['ignored files in another way', [...GIT_STATUS, '--ignored=traditional']],
  ])('runs in its one form only, and not with %s', (_, args) => {
    expect(() => buildInvocation(['status', ...args], {})).toThrow(TypeError);
  });
});
