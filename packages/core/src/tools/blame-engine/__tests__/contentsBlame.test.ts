// filid:contract AC-blame-contents
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import type { FileBlame } from '../types/fileBlame';
import { bytes, countedEngine } from './helpers/blameFixture';

const IGNORE = '.git-blame-ignore-revs';
const numbered = (count: number) =>
  Array.from({ length: count }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
const commitOf = (blame: FileBlame, line: number) =>
  blame.groups.find((g) => line >= g.finalLine && line < g.finalLine + g.count)
    ?.commit;
const blameCalls = (calls: string[][]) =>
  calls.filter((call) => call[1] === 'blame');

describe('blaming unsaved contents', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  const seeded = () => {
    repository = TestRepository.create();
    repository.write('f.txt', numbered(6));
    const first = repository.commit('Seed');
    return { first, wt: repository.worktree() };
  };
  const edited = Buffer.from(
    'line 1\nline 2\nline 3\nnew a\nnew b\nnew c\nline 4\nline 5\nline 6\n',
  );

  it('gives the inserted lines no commit and the others their HEAD commit', async () => {
    const { first, wt } = seeded();
    const answer = await countedEngine().engine.blameContents(
      wt,
      bytes('f.txt'),
      edited,
    );
    const blame = answer.ok ? answer.value.blame : undefined;
    expect(blame?.lineCount).toBe(9);
    const commits = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
      blame === undefined ? undefined : commitOf(blame, n),
    );
    const zero = '0'.repeat(40);
    expect(commits).toEqual([
      first,
      first,
      first,
      zero,
      zero,
      zero,
      first,
      first,
      first,
    ]);
  });

  it('passes the contents on standard input with the chosen options', async () => {
    const { first, wt } = seeded();
    repository.write(IGNORE, `${first}\n`);
    const { engine, calls } = countedEngine();
    await engine.blameContents(wt, bytes('f.txt'), edited);
    const call = blameCalls(calls).at(-1) ?? [];
    expect(call).toEqual(
      expect.arrayContaining(['--porcelain', '--contents', '-', '-w', '-M']),
    );
    expect(call).toEqual(
      expect.arrayContaining(['--ignore-revs-file', IGNORE]),
    );
    expect(call).not.toContain(first);
  });

  it('stores nothing and answers as unsaved without a key', async () => {
    const { wt } = seeded();
    const store = createMemoryCacheStore();
    const answer = await countedEngine(store).engine.blameContents(
      wt,
      bytes('f.txt'),
      edited,
    );
    expect(answer.ok && answer.value.source).toBe('unsaved');
    expect(answer.ok && answer.value.key).toBeUndefined();
    expect((await store.stats()).entries).toBe(0);
  });

  it('blames a saved file that differs from HEAD through standard input too', async () => {
    const { first, wt } = seeded();
    repository.write('f.txt', edited);
    const { engine, calls } = countedEngine();
    const answer = await engine.blameFile(wt, bytes('f.txt'), first);
    expect(answer.ok && answer.value.source).toBe('working-tree');
    expect(blameCalls(calls).at(-1)).toEqual(
      expect.arrayContaining(['--contents', '-']),
    );
  });

  it('counts a last line without a newline', async () => {
    const { wt } = seeded();
    const answer = await countedEngine().engine.blameContents(
      wt,
      bytes('f.txt'),
      Buffer.from('line 1\nline 2\nunfinished'),
    );
    expect(answer.ok && answer.value.blame.lineCount).toBe(3);
  });

  it('defers a locked partial clone without starting git, and answers a cancel', async () => {
    const { wt } = seeded();
    const partial = { ...wt, partialClone: true };
    const { engine, calls } = countedEngine();
    expect(await engine.blameContents(partial, bytes('f.txt'), edited)).toEqual(
      { ok: false, error: { kind: 'deferred-partial-clone' } },
    );
    expect(calls).toEqual([]);
    const abort = new AbortController();
    abort.abort();
    expect(
      await engine.blameContents(wt, bytes('f.txt'), edited, abort.signal),
    ).toMatchObject({ ok: false, error: { kind: 'cancelled' } });
  });

  it('remembers an ignore file git refused, so the next pause runs one blame', async () => {
    const { wt } = seeded();
    repository.write(IGNORE, 'not-a-commit\n');
    const { engine, calls } = countedEngine();
    const first = await engine.blameContents(wt, bytes('f.txt'), edited);
    expect(first.ok && first.value.ignoreFile).toBe('invalid');
    const before = blameCalls(calls).length;
    await engine.blameContents(wt, bytes('f.txt'), edited);
    expect([before, blameCalls(calls).length - before]).toEqual([2, 1]);
  });

  it('blames the contents of a document whose file is gone from disk', async () => {
    const { first, wt } = seeded();
    fs.rmSync(path.join(repository.root, 'f.txt'));
    const answer = await countedEngine().engine.blameContents(
      wt,
      bytes('f.txt'),
      edited,
    );
    expect(answer.ok && commitOf(answer.value.blame, 1)).toBe(first);
  });
});
