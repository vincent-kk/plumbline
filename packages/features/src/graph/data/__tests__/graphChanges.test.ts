// filid:contract AC-graph-data-changes
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import type { GitRunner } from '@plumbline/tools/git';
import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readStatus } from '../lib/changes/readStatus';
import { readGraphChanges } from '../lib/changes/readGraphChanges';

/** A runner whose output arrives one byte at a time. */
const byteByByte = (): GitRunner => {
  const runner = testRunner();
  return {
    ...runner,
    stream: async function* (...call) {
      for await (const chunk of runner.stream(...call)) {
        yield* [...chunk].map((byte) => Uint8Array.of(byte));
      }
    },
  };
};

describe('what is not committed', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', 'one\n');
    repository.write('b.txt', 'one\n');
    repository.write('.gitignore', 'ignored\n');
    repository.commit('One');
  });
  afterEach(() => repository.dispose());

  const read = async (runner = testRunner()) => {
    const changes = await readGraphChanges(runner, repository.worktree());
    return changes.ok ? changes.value : changes.error;
  };
  const NOTHING = { changed: 0, untracked: 0, conflicted: 0 };

  it('is nothing after a commit', async () => {
    expect(await read()).toEqual(NOTHING);
  });

  it('counts each file once, staged or not, and those git does not track', async () => {
    repository.write('a.txt', 'two\n');
    repository.run(['add', 'a.txt']);
    repository.write('a.txt', 'three\n');
    repository.run(['mv', 'b.txt', 'c.txt']);
    repository.write('folder/new 1', '');
    repository.write(oddName('folder/new\n? 2'), '');
    repository.write('ignored', '');
    // A rename is a deleted and an added file.
    expect(await read()).toEqual({ ...NOTHING, changed: 3, untracked: 2 });
  });

  it('counts the same whatever the user set for status', async () => {
    repository.write('a.txt', 'two\n');
    repository.write('folder/x', '');
    repository.write('folder/y', '');
    for (const [name, value] of [
      ['status.showUntrackedFiles', 'no'],
      ['status.short', 'true'],
      ['status.showStash', 'true'],
      ['status.renames', 'copies'],
      ['status.relativePaths', 'false'],
    ] as const) {
      repository.run(['config', name, value]);
    }
    expect(await read()).toEqual({ ...NOTHING, changed: 1, untracked: 2 });
  });

  it('counts an entry that arrives in pieces', async () => {
    repository.write('a.txt', 'two\n');
    repository.write('한글', '');
    repository.write(oddName('? 1 u'), '');
    expect(await read(byteByByte())).toEqual({
      ...NOTHING,
      changed: 1,
      untracked: 2,
    });
  });

  it('has a whole branch name although it arrives in pieces', async () => {
    repository.run(['checkout', '-q', '--orphan', '새/가지']);
    const status = await readStatus(byteByByte(), repository.worktree());
    expect(status).toMatchObject({ ok: true, value: { branch: '새/가지' } });
  });

  it('counts a submodule for its commit, and starts nothing for edits inside', async () => {
    const inner = TestRepository.create();
    inner.write('x', '1');
    inner.commit('Inner');
    const allow = ['-c', 'protocol.file.allow=always'];
    repository.run([...allow, 'submodule', 'add', '-q', inner.root, 'sub']);
    repository.commit('Add');
    repository.write('sub/x', '2');
    expect(await read()).toEqual(NOTHING);
    repository.run(['-C', 'sub', 'commit', '-qam', 'Edit']);
    expect(await read()).toEqual({ ...NOTHING, changed: 1 });
    inner.dispose();
  });

  it('is counted in one background call that may not fetch', async () => {
    const { runner, calls } = countingRunner();
    await read(runner);
    expect(calls).toHaveLength(1);
  });

  it('tells a merge and its conflicts', async () => {
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('a.txt', 'side\n');
    repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('a.txt', 'main\n');
    repository.commit('Main');
    repository.run(['merge', 'side'], { allowFail: true });
    expect(await read()).toEqual({
      changed: 1,
      untracked: 0,
      conflicted: 1,
      operation: 'merge',
    });
  });

  it('is of the worktree that was asked, also for what is not ended there', async () => {
    repository.run([
      'worktree',
      'add',
      '-q',
      repository.sibling('w'),
      '-b',
      'w',
    ]);
    const linked = repository.adopt('w');
    linked.write('new', '');
    linked.run(['bisect', 'start']);
    expect(await read()).toEqual(NOTHING);
    const gitDir = path.join(repository.root, '.git/worktrees/w');
    const wt = { ...linked.worktree(), gitDir };
    const changes = await readGraphChanges(testRunner(), wt);
    expect(changes).toEqual({
      ok: true,
      value: { ...NOTHING, untracked: 1, operation: 'bisect' },
    });
  });

  it('is a failure when git fails', async () => {
    fs.writeFileSync(path.join(repository.root, '.git/index'), 'broken');
    expect(await read()).toMatchObject({ kind: 'fatal' });
  });
});
