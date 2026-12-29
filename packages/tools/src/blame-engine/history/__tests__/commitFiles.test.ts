// filid:contract AC-history-files
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '#tools/__tests__/helpers/oddName';
import {
  countingRunner,
  testRunner,
} from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { collectGarbage } from '#tools/__tests__/helpers/collectGarbage';
import { readCommitFiles } from '../lib/readCommitFiles';
import { parseChanges } from '../lib/utils/parseChanges';

/** A name that git quotes when it prints it for a person. */
const ADDED = oddName('added\ttab.txt');

const NONE = '0'.repeat(40);
const MB = 1024 * 1024;

describe('the files a commit changed', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());

  const read = async (commit: string, limit = 100, of = repository) => {
    const list = await readCommitFiles(
      testRunner(),
      of.worktree(),
      commit,
      limit,
    );
    if (!list.ok) {
      throw new Error(list.error.kind);
    }
    return list.value;
  };
  const id = (name: string) => repository.text(['rev-parse', name]);

  it('hold nothing else of what git wrote', async () => {
    const entry = `:100644 100644 ${'a'.repeat(40)} ${'b'.repeat(40)} M\0a file with a long name.txt\0`;
    const written = Buffer.from(entry.repeat(20_000));
    // V8 keeps a long text outside of its heap.
    const held = async () => {
      await collectGarbage();
      const { external, heapUsed } = process.memoryUsage();
      return external + heapUsed;
    };
    const before = await held();
    // Of every answer one file is kept, as of a commit whose first files are shown.
    const kept = Array.from({ length: 30 }, () => parseChanges(written)[0]);
    expect(kept.every((file) => file?.oldId === 'a'.repeat(40))).toBe(true);
    expect((await held()) - before).toBeLessThan(5 * MB);
  });

  it('are told with both sides, their lines and their names', async () => {
    repository.write('gone.txt', '1\n2\n');
    repository.write('edit me.txt', '1\n2\n3\n');
    repository.write('old/한글 이름.txt', 'same\n'.repeat(9));
    repository.write('image.bin', Buffer.from([0, 1, 2]));
    repository.write('link', 'a file\n');
    const parent = repository.commit('Before');
    fs.rmSync(path.join(repository.root, 'gone.txt'));
    fs.rmSync(path.join(repository.root, 'link'));
    fs.symlinkSync('image.bin', path.join(repository.root, 'link'));
    repository.write('edit me.txt', '1\ntwo\n3\n4\n');
    repository.write('image.bin', Buffer.from([0, 1, 3]));
    repository.write(ADDED, 'x\n');
    repository.run(['mv', 'old/한글 이름.txt', 'new.txt']);
    const commit = repository.commit('After');
    const list = await read(commit);
    expect(list).toMatchObject({ parent, total: 6 });
    expect(list.files.map((file) => ({ ...file, oldId: 0, newId: 0 }))).toEqual(
      [
        {
          status: 'added',
          path: ADDED,
          additions: 1,
          deletions: 0,
          oldMode: '000000',
          newMode: '100644',
        },
        {
          status: 'modified',
          path: 'edit me.txt',
          additions: 2,
          deletions: 1,
          oldMode: '100644',
          newMode: '100644',
        },
        {
          status: 'deleted',
          path: 'gone.txt',
          additions: 0,
          deletions: 2,
          oldMode: '100644',
          newMode: '000000',
        },
        {
          status: 'modified',
          path: 'image.bin',
          oldMode: '100644',
          newMode: '100644',
        },
        {
          status: 'retyped',
          path: 'link',
          additions: 1,
          deletions: 1,
          oldMode: '100644',
          newMode: '120000',
        },
        {
          status: 'renamed',
          path: 'new.txt',
          oldPath: 'old/한글 이름.txt',
          additions: 0,
          deletions: 0,
          oldMode: '100644',
          newMode: '100644',
        },
      ].map((file) => ({ ...file, oldId: 0, newId: 0 })),
    );
    // Without their lines they are the same files, and none passes for a binary one.
    const { calls, runner } = countingRunner();
    const names = await readCommitFiles(
      ...([runner, repository.worktree(), commit, 100] as const),
      { countsLines: false },
    );
    expect(names).toEqual({
      ok: true,
      value: {
        ...list,
        files: list.files.map(
          ({ additions: _added, deletions: _deleted, ...file }) => ({
            ...file,
            isUncounted: true,
          }),
        ),
      },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).not.toContain('--numstat');
    const ids = list.files.map(({ oldId, newId }) => [oldId, newId]);
    const before = (name: string) => id(`${parent}:${name}`);
    const after = (name: string) => id(`${commit}:${name}`);
    expect(ids).toEqual([
      [NONE, after(ADDED)],
      [before('edit me.txt'), after('edit me.txt')],
      [before('gone.txt'), NONE],
      [before('image.bin'), after('image.bin')],
      [before('link'), after('link')],
      [before('old/한글 이름.txt'), after('new.txt')],
    ]);
  });

  it('are all added in the first commit, and in the last one of a shallow clone', async () => {
    repository.write('a.txt', '1\n');
    const first = repository.commit('First');
    const root = await read(first);
    expect(root).not.toHaveProperty('parent');
    expect(root.files).toMatchObject([{ status: 'added', oldId: NONE }]);
    repository.write('b.txt', '1\n');
    const second = repository.commit('Second');
    expect(await read(second)).toMatchObject({ parent: first, total: 1 });
    const url = `file://${repository.root}`;
    repository.run([
      ...['clone', '-q', '--depth=1', url],
      repository.sibling('shallow'),
    ]);
    const shallow = await read(second, 100, repository.adopt('shallow'));
    expect(shallow).not.toHaveProperty('parent');
    expect(shallow).toMatchObject({ total: 2, parentIsMissing: true });
    expect(root).not.toHaveProperty('parentIsMissing');
  });

  it('of a merge are those that differ from its first parent', async () => {
    repository.write('a.txt', '1\n');
    const first = repository.commit('First');
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('side.txt', 'side\n');
    repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('main.txt', 'main\n');
    const main = repository.commit('Main');
    repository.run(['merge', '-q', '--no-ff', '-m', 'Merge', 'side']);
    const list = await read(repository.head());
    expect(first).not.toBe(main);
    expect(list.parent).toBe(main);
    expect(list.files.map((file) => file.path)).toEqual(['side.txt']);
  });

  it('may be none, and are cut at the limit with the number of all', async () => {
    repository.write('a.txt', '1\n');
    const first = repository.commit('First');
    repository.run(['commit', '-q', '--allow-empty', '-m', 'Nothing']);
    expect(await read(repository.head())).toEqual({
      parent: first,
      files: [],
      total: 0,
    });
    for (let at = 0; at < 5; at++) {
      repository.write(`${at}.txt`, 'x\n');
    }
    const list = await read(repository.commit('Many'), 3);
    expect(list.files.map((file) => file.path)).toEqual([
      '0.txt',
      '1.txt',
      '2.txt',
    ]);
    expect(list.total).toBe(5);
  });

  it("do not follow the user's settings, and start no tool of the user", async () => {
    const marker = repository.sibling('external-ran');
    const tool = repository.sibling('external.sh');
    fs.writeFileSync(tool, `#!/bin/sh\ntouch "${marker}"\n`, { mode: 0o755 });
    repository.write('.gitattributes', '*.txt diff=upper\n');
    repository.write('b.txt', 'same\n'.repeat(9));
    repository.write('d/a.txt', '1\n');
    repository.commit('Before');
    repository.run(['mv', 'b.txt', 'c.txt']);
    repository.write('d/a.txt', '2\n');
    const commit = repository.commit('After');
    const before = await read(commit);
    const order = repository.sibling('order');
    fs.writeFileSync(order, 'd/a.txt\n');
    for (const [key, value] of [
      ['diff.external', tool],
      ['diff.upper.textconv', tool],
      ['diff.renames', 'false'],
      ['diff.orderFile', order],
      ['diff.relative', 'true'],
      ['log.diffMerges', 'off'],
      ['log.decorate', 'full'],
      ['color.ui', 'always'],
    ] as const) {
      repository.run(['config', key, value]);
    }
    expect(await read(commit)).toEqual(before);
    expect(before.files).toHaveLength(2);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it('are told without their lines in a partial clone, unless the caller lets git fetch', async () => {
    const lines = (last: string) => `${'line\n'.repeat(20)}${last}\n`;
    repository.write('same.txt', lines('same'));
    repository.write('near.txt', lines('near'));
    repository.write('mode.txt', '1\n');
    repository.write('gone.txt', '1\n');
    const parent = repository.commit('First');
    repository.run(['mv', 'same.txt', 'moved.txt']);
    repository.run(['mv', 'near.txt', 'other.txt']);
    repository.write('other.txt', lines('changed'));
    repository.write('mode.txt', '2\n');
    repository.run(['rm', '-q', 'gone.txt']);
    const commit = repository.commit('Second');
    repository.write('mode.txt', '3\n');
    repository.commit('Third');
    repository.run(['config', 'uploadpack.allowFilter', 'true']);
    const url = `file://${repository.root}`;
    repository.run([
      ...['clone', '-q', '--filter=blob:none', url],
      repository.sibling('partial'),
    ]);
    const clone = repository.adopt('partial');
    const folder = path.join(clone.root, '.git/objects/pack');
    const packs = () => fs.readdirSync(folder).length;
    const before = packs();
    const list = await read(commit, 100, clone);
    expect(packs()).toBe(before);
    expect(list).toMatchObject({ parent, total: 5 });
    // A file that is renamed and changed cannot be known for one without its contents.
    expect(
      list.files.map(({ oldPath, path: name, status }) =>
        [status, oldPath, name].filter(Boolean).join(' '),
      ),
    ).toEqual([
      ...['deleted gone.txt', 'modified mode.txt'],
      ...['renamed same.txt moved.txt', 'deleted near.txt', 'added other.txt'],
    ]);
    for (const file of list.files) {
      expect(file).toMatchObject({ isUncounted: true });
      expect(file).not.toHaveProperty('additions');
    }
    const wt = { ...clone.worktree(), partialClone: true };
    // One that git may not count anyway is told in the same way, or the number of files would change with the lines.
    const names = await readCommitFiles(testRunner(), wt, commit, 100, {
      countsLines: false,
    });
    expect(names).toEqual({ ok: true, value: list });
    const fetched = await readCommitFiles(testRunner(), wt, commit, 9, {
      ...{ mayFetch: true, countsLines: false },
    });
    expect(packs()).toBeGreaterThan(before);
    expect(fetched).toMatchObject({ ok: true, value: { total: 4 } });
    expect(JSON.stringify(fetched)).not.toContain('isUncounted');
    const whole = await readCommitFiles(
      ...([testRunner(), repository.worktree(), commit, 9] as const),
      { countsLines: false },
    );
    expect(whole).toMatchObject({ ok: true, value: { total: 4 } });
  });

  it('are not told without the folders of a commit either, which git may not fetch', async () => {
    repository.write('a/b.txt', '1\n');
    repository.commit('First');
    repository.write('a/b.txt', '2\n');
    const commit = repository.commit('Second');
    repository.run(['config', 'uploadpack.allowFilter', 'true']);
    const url = `file://${repository.root}`;
    repository.run([
      ...['clone', '-q', '--no-checkout', '--filter=tree:0', url],
      repository.sibling('bare'),
    ]);
    const wt = repository.adopt('bare').worktree();
    expect(await readCommitFiles(testRunner(), wt, commit, 9)).toMatchObject({
      ...{ ok: false, error: { kind: 'data-not-fetched' } },
    });
  });

  it('are not read after a cancel, nor for anything but a commit id', async () => {
    repository.write('a.txt', '1\n');
    const commit = repository.commit('First');
    const signal = AbortSignal.abort();
    const { calls, runner } = countingRunner();
    expect(
      await readCommitFiles(runner, repository.worktree(), commit, 9, {
        signal,
      }),
    ).toEqual({ ok: false, error: { kind: 'cancelled' } });
    expect(calls).toHaveLength(1);
    for (const forged of ['HEAD', '--output=/tmp/x', 'a'.repeat(39)]) {
      await expect(read(forged)).rejects.toThrow(TypeError);
    }
  });
});
