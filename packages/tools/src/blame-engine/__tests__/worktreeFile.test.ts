// filid:contract AC-blame-worktree-file
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '#tools/__tests__/helpers/oddName';
import { countingRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { isToBeCommitted } from '../lib/worktreeFile/isToBeCommitted';
import { readWriteTime } from '../lib/worktreeFile/readWriteTime';

describe('a file that no commit has', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());

  const ask = (name: string, signal?: AbortSignal) =>
    isToBeCommitted(
      countingRunner().runner,
      repository.worktree(),
      Buffer.from(name),
      signal,
    );

  it('is to be committed when it is not tracked or only staged, whatever its name', async () => {
    const names = [
      ...['new.txt', '한글 이름.txt'],
      ...['[a]*.txt', ':(top)b.txt'].map(oddName),
    ];
    for (const name of names) {
      repository.write(name, 'one\n');
      expect(await ask(name), name).toBe(true);
    }
    repository.run(['add', '.']);
    for (const name of names) {
      expect(await ask(name), name).toBe(true);
    }
    // A name is no pattern that others match.
    expect(await ask('*.txt')).toBe(false);
  });

  it('is not when git ignores it, unless it was staged all the same', async () => {
    repository.write('.gitignore', 'own.local\nbuild/\n');
    repository.write('.git/info/exclude', 'own.txt\n');
    for (const name of ['own.local', 'build/out.js', 'own.txt']) {
      repository.write(name, 'one\n');
      expect(await ask(name), name).toBe(false);
    }
    repository.run(['add', '-f', 'own.local']);
    expect(await ask('own.local')).toBe(true);
  });

  it('is not when git cannot tell', async () => {
    repository.write('new.txt', 'one\n');
    expect(await ask('new.txt', AbortSignal.abort())).toBe(false);
    fs.writeFileSync(path.join(repository.root, '.git/index'), 'no index');
    expect(await ask('new.txt')).toBe(false);
  });

  it('has the time at which it was written, and none when it is not there', async () => {
    const file = path.join(repository.root, 'new.txt');
    expect(await readWriteTime(file)).toBeUndefined();
    repository.write('new.txt', 'one\n');
    fs.utimesSync(file, 1_700_000_000, 1_700_000_100);
    expect(await readWriteTime(file)).toBe(1_700_000_100);
  });
});
