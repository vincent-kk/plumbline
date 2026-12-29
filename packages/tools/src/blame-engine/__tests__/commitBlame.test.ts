// filid:contract AC-blame-commit
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { bytes, countedEngine } from './helpers/blameFixture';
import { partialCloneFixture } from './helpers/partialCloneFixture';

const FILE = bytes('f.txt');
const named = (calls: string[][], name: string) =>
  calls.filter((call) => call[1] === name);

describe('blaming a file at a commit', () => {
  let repository: TestRepository;
  let first: string;
  let second: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('f.txt', 'one\ntwo\n');
    first = repository.commit('first');
    repository.write('f.txt', 'one\nTWO\n');
    second = repository.commit('second');
    repository.write('f.txt', 'ONE\nTWO\n');
    repository.commit('third');
  });
  afterEach(() => repository.dispose());

  it('gives its table whatever the file on the disk is, and from the cache the next time', async () => {
    const wt = repository.worktree();
    repository.write('f.txt', 'something else\n');
    const { engine, calls } = countedEngine();
    const answer = await engine.ofCommit.blameFile(wt, FILE, second);
    expect(answer).toMatchObject({
      ok: true,
      value: {
        source: 'git',
        blame: {
          lineCount: 2,
          groups: [{ commit: first }, { commit: second }],
        },
      },
    });
    expect(named(calls, 'diff')).toEqual([]);
    const again = await engine.ofCommit.blameFile(wt, FILE, second);
    expect(again).toMatchObject({ ok: true, value: { source: 'cache' } });
    expect(named(calls, 'blame')).toHaveLength(1);
  });

  it('needs no file on the disk', async () => {
    fs.rmSync(path.join(repository.root, 'f.txt'));
    const { engine } = countedEngine();
    const answer = await engine.ofCommit.blameFile(
      ...([repository.worktree(), FILE, first] as const),
    );
    expect(answer).toMatchObject({
      ok: true,
      value: { blame: { groups: [{ commit: first, count: 2 }] } },
    });
  });

  it('forgets nothing of the files at HEAD', async () => {
    const wt = repository.worktree();
    const head = repository.head();
    const { engine, keys } = countedEngine();
    await engine.blameFile(wt, FILE, head);
    const era = keys.maskEra(wt);
    await engine.ofCommit.blameFile(wt, FILE, first);
    await engine.ofCommit.blameWithMarks(wt, FILE, first);
    await engine.ofCommit.fetchAndBlame(wt, FILE, first);
    expect(keys.maskEra(wt)).toBe(era);
  });

  it('is fetched for a partial clone whose file is gone from the disk', async () => {
    const fixture = partialCloneFixture();
    try {
      const { clone, wt } = fixture.clone('partial', 'blob:none');
      const file = bytes('big.txt');
      const head = clone.head();
      fs.rmSync(path.join(clone.root, 'big.txt'));
      const { engine } = countedEngine();
      const { ofCommit } = engine;
      expect(await ofCommit.blameFile(wt, file, head)).toMatchObject({
        ...{ ok: false, error: { kind: 'deferred-partial-clone' } },
      });
      expect(await ofCommit.fetchAndBlame(wt, file, head)).toMatchObject({
        ...{ ok: true, value: { blame: await fixture.fullTable('big.txt') } },
      });
      const again = await ofCommit.blameFile(wt, file, head);
      expect(again.ok).toBe(true);
    } finally {
      fixture.dispose();
    }
  });

  it('tells of a file that the commit does not have that nothing is to be blamed', async () => {
    const { engine } = countedEngine();
    const answer = await engine.ofCommit.blameFile(
      ...([repository.worktree(), bytes('none.txt'), first] as const),
    );
    expect(answer).toMatchObject({ ok: false, error: { kind: 'no-key' } });
  });
});
