// filid:contract AC-history-read
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { oddName } from '#core/__tests__/helpers/oddName';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import { ofVersion } from '#core/__tests__/helpers/ofVersion';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import type { RepoWorktree } from '#core/tools/repo';
import { listFileHistory } from '../lib/listFileHistory';
import { readCommitBody } from '../lib/readCommitBody';
import { readCommitPatch } from '../lib/readCommitPatch';
import { readRevisionFile } from '../lib/readRevisionFile';

const bytes = (text: string) => Uint8Array.from(Buffer.from(text));
const text = (value: Uint8Array) => Buffer.from(value).toString();

describe('commit and file history', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  const worktree = () => repository.worktree();
  /** old.txt, renamed to new.txt with an edit, then edited again under a mapped name. */
  const renamed = () => {
    repository = TestRepository.create();
    repository.write('old.txt', 'one\ntwo\nthree\nfour\n');
    const first = repository.commit('Add old');
    repository.run(['mv', 'old.txt', 'new.txt']);
    repository.write('new.txt', 'one\ntwo\nthree\nfour\nfive\n');
    const second = repository.commit('Rename to new');
    repository.write(
      '.mailmap',
      'Mapped Name <mapped@example.invalid> <author@example.invalid>\n',
    );
    repository.write('new.txt', 'ONE\ntwo\nthree\nfour\nfive\n');
    const third = repository.commit('Shout one');
    return { first, second, third };
  };

  it('reads a file at a commit, under the name it had then', async () => {
    const { first, third } = renamed();
    const runner = testRunner();
    const old = await readRevisionFile(
      runner,
      worktree(),
      first,
      bytes('old.txt'),
    );
    const now = await readRevisionFile(
      runner,
      worktree(),
      third,
      bytes('new.txt'),
    );
    expect(old.ok && text(old.value)).toBe('one\ntwo\nthree\nfour\n');
    expect(now.ok && text(now.value)).toBe('ONE\ntwo\nthree\nfour\nfive\n');
  });

  it('reads a commit with mapped names and a plain patch under hostile diff settings', async () => {
    const { third } = renamed();
    const marker = path.join(repository.root, '..', 'external-ran');
    const tool = path.join(repository.root, '..', 'external.sh');
    fs.writeFileSync(tool, `#!/bin/sh\ntouch "${marker}"\n`, { mode: 0o755 });
    for (const [key, value] of [
      ['diff.noprefix', 'true'],
      ['diff.mnemonicPrefix', 'true'],
      ['diff.external', tool],
      ['color.diff', 'always'],
      ['diff.relative', 'true'],
      ['diff.upper.textconv', 'tr a-z A-Z'],
    ]) {
      repository.run(['config', key!, value!]);
    }
    repository.write('.gitattributes', 'new.txt diff=upper\n');
    const patch = await readCommitPatch(
      testRunner(),
      worktree(),
      third,
      1 << 20,
    );
    expect(patch.ok).toBe(true);
    const body = patch.ok ? patch.value.text : '';
    expect(body).toContain(`commit ${third}`);
    expect(body).toContain('Mapped Name <mapped@example.invalid>');
    expect(body).toContain('Shout one');
    expect(body).toContain('diff --git a/new.txt b/new.txt');
    expect(body).toContain('-one\n+ONE\n');
    expect(body).not.toContain('\u001b[');
    expect(fs.existsSync(marker)).toBe(false);
    expect(patch.ok && patch.value.truncated).toBe(false);
  });

  it('shows a root commit against the empty tree and a merge against its first parent', async () => {
    const { first } = renamed();
    const root = await readCommitPatch(
      testRunner(),
      worktree(),
      first,
      1 << 20,
    );
    expect(root.ok && root.value.text).toContain('+one\n+two\n');
    repository.run(['checkout', '-q', '-b', 'side', first]);
    repository.write('side.txt', 'side\n');
    repository.commit('Side file');
    repository.run(['checkout', '-q', 'main']);
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '-m', 'Merge side', 'side']);
    const merge = await readCommitPatch(
      testRunner(),
      worktree(),
      repository.head(),
      1 << 20,
    );
    expect(merge.ok && merge.value.text).toContain('+side\n');
    expect(merge.ok && merge.value.text).not.toContain('ONE');
  });

  it('cuts a patch at its limit and says so', async () => {
    repository = TestRepository.create();
    repository.write('big.txt', `${'line of text\n'.repeat(5000)}`);
    const big = repository.commit('Add big');
    const patch = await readCommitPatch(testRunner(), worktree(), big, 4096);
    expect(patch.ok && patch.value.truncated).toBe(true);
    expect(patch.ok && Buffer.byteLength(patch.value.text)).toBeLessThanOrEqual(
      4096,
    );
  });

  it('lists the commits of a file newest first, through its rename, with mapped names', async () => {
    const { first, second, third } = renamed();
    const history = await listFileHistory(
      testRunner(),
      worktree(),
      third,
      bytes('new.txt'),
      200,
    );
    expect(history.ok && history.value.truncated).toBe(false);
    const entries = history.ok ? history.value.entries : [];
    expect(entries.map((entry) => entry.commit)).toEqual([
      third,
      second,
      first,
    ]);
    expect(entries.map((entry) => entry.summary)).toEqual([
      'Shout one',
      'Rename to new',
      'Add old',
    ]);
    expect(entries[0]).toMatchObject({
      authorName: 'Mapped Name',
      authorEmail: 'mapped@example.invalid',
    });
    expect(entries.every((entry) => Number.isInteger(entry.authorTime))).toBe(
      true,
    );
  });

  it('tells the paths of a file on both sides of each commit that changed it', async () => {
    repository = TestRepository.create();
    const lines = Array.from({ length: 20 }, (_, at) => `${at}\n`).join('');
    const odd = oddName('odd\nname.txt');
    repository.write('source.txt', lines);
    const start = repository.commit('Start');
    repository.write(odd, `${lines}copied\n`);
    const copied = repository.commit('Copy');
    repository.run(['rm', '-q', odd]);
    const deleted = repository.commit('Delete');
    repository.write(odd, 'other\n'.repeat(9));
    const added = repository.commit('Add');
    repository.run(['mv', odd, '한 글.txt']);
    const moved = repository.commit('Rename');
    repository.write('한 글.txt', 'other\n'.repeat(8));
    const edited = repository.commit('Edit');
    repository.run(['config', 'diff.renames', 'false']);
    const list = async (wt: RepoWorktree, at: string) => {
      const name = bytes('한 글.txt');
      const read = await listFileHistory(testRunner(), wt, at, name, 9);
      return (read.ok ? read.value.entries : []).map(
        ({ commit, path: own, previous, parentIsMissing }) => ({
          ...{ commit, own, previous, parentIsMissing },
        }),
      );
    };
    expect(await list(worktree(), edited)).toEqual([
      {
        ...{ commit: edited, own: '한 글.txt' },
        previous: { commit: moved, path: '한 글.txt' },
      },
      {
        ...{ commit: moved, own: '한 글.txt' },
        previous: { commit: added, path: odd },
      },
      { commit: added, own: odd },
      { commit: deleted, previous: { commit: copied, path: odd } },
      {
        ...{ commit: copied, own: odd },
        previous: { commit: start, path: 'source.txt' },
      },
      { commit: start, own: 'source.txt' },
    ]);
    const cut = repository.sibling('cut');
    const from = `file://${repository.root}`;
    repository.run(['clone', '-q', '--depth=1', from, cut]);
    const shallow = repository.adopt('cut').worktree();
    expect(await list(shallow, edited)).toEqual([
      { commit: edited, own: '한 글.txt', parentIsMissing: true },
    ]);
  });

  it('keeps at most the limit of commits and says there were more', async () => {
    const { third } = renamed();
    const history = await listFileHistory(
      testRunner(),
      worktree(),
      third,
      bytes('new.txt'),
      2,
    );
    expect(
      history.ok && [history.value.entries.length, history.value.truncated],
    ).toEqual([2, true]);
  });

  it('refuses an argument that is not a commit id before git runs', async () => {
    renamed();
    const runner = testRunner();
    for (const forged of [
      '--output=/tmp/x',
      'HEAD',
      'a'.repeat(39),
      'A'.repeat(40),
    ]) {
      await expect(
        readRevisionFile(runner, worktree(), forged, bytes('new.txt')),
      ).rejects.toThrow(TypeError);
      await expect(
        readCommitPatch(runner, worktree(), forged, 1024),
      ).rejects.toThrow(TypeError);
      await expect(readCommitBody(runner, worktree(), forged)).rejects.toThrow(
        TypeError,
      );
      await expect(
        listFileHistory(runner, worktree(), forged, bytes('new.txt'), 1),
      ).rejects.toThrow(TypeError);
    }
  });

  it('reads a whole message in UTF-8, in the background, as it reads a list nobody clicked for', async () => {
    repository = TestRepository.create();
    repository.run(['config', 'i18n.logOutputEncoding', 'ISO-8859-1']);
    repository.write('a.txt', 'a\n');
    const commit = repository.commit('Ünder\n\nThe body\n\nThe end');
    // An older git takes more calls, of which `sides.test.ts` tells.
    const { run, ...runner } = ofVersion(testRunner(), '2.56.0');
    const flags: unknown[] = [];
    const signals: unknown[] = [];
    const noting: typeof run = (wt, args, options) => {
      flags.push(options?.background);
      signals.push(options?.signal);
      return run(wt, args, options);
    };
    const reader = { ...runner, run: noting };
    const { signal } = new AbortController();
    const body = await readCommitBody(reader, worktree(), commit, signal);
    expect(signals).toEqual([signal]);
    expect(body.ok && body.value.trim()).toBe('Ünder\n\nThe body\n\nThe end');
    const list = (options?: { background: boolean }) =>
      listFileHistory(reader, worktree(), commit, bytes('a.txt'), 1, options);
    await list({ background: true });
    await list();
    expect(flags).toEqual([true, true, undefined]);
  });

  it('answers a failure for a path the commit does not have', async () => {
    const { first } = renamed();
    const missing = await readRevisionFile(
      testRunner(),
      worktree(),
      first,
      bytes('new.txt'),
    );
    expect(missing.ok).toBe(false);
  });

  it('gives for a submodule the line that git writes in a patch', async () => {
    repository = TestRepository.create();
    const id = '1'.repeat(40);
    const entry = `160000,${id},module`;
    repository.run(['update-index', '--add', '--cacheinfo', entry]);
    repository.run(['commit', '-q', '-m', 'Module']);
    const commit = repository.head();
    const read = (name: string, mayFetch: boolean) =>
      readRevisionFile(testRunner(), worktree(), commit, bytes(name), {
        mayFetch,
      });
    // git says in other words that it is no file when it may not fetch.
    for (const mayFetch of [true, false]) {
      const linked = await read('module', mayFetch);
      expect(linked.ok && text(linked.value)).toBe(`Subproject commit ${id}\n`);
      expect((await read('none', mayFetch)).ok).toBe(false);
    }
  });

  it('stops reading a patch once the limit is passed', async () => {
    const { first } = renamed();
    let read = 0;
    const endless = async function* () {
      for (; read < 1000; read++) {
        yield Buffer.from('a line of patch\n');
      }
    };
    const patch = await readCommitPatch(
      { ...testRunner(), stream: endless },
      worktree(),
      first,
      100,
    );
    expect(patch.ok && patch.value.truncated).toBe(true);
    expect(read).toBeLessThan(10);
  });

  it('keeps three context lines and the path order of git under configured ones', async () => {
    repository = TestRepository.create();
    const lines = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    repository.write('a.txt', `${lines.join('\n')}\n`);
    repository.write('b.txt', 'b\n');
    repository.commit('Seed');
    repository.write('a.txt', `${lines.join('\n').replace('5', 'five')}\n`);
    repository.write('b.txt', 'B\n');
    const both = repository.commit('Change both');
    const order = repository.sibling('order');
    fs.writeFileSync(order, 'b.txt\na.txt\n');
    repository.run(['config', 'diff.context', '0']);
    repository.run(['config', 'diff.orderFile', order]);
    const patch = await readCommitPatch(
      testRunner(),
      worktree(),
      both,
      1 << 20,
    );
    const body = patch.ok ? patch.value.text : '';
    expect(body).toContain('@@ -2,7 +2,7 @@');
    expect(body.indexOf('--- a/a.txt')).toBeGreaterThan(-1);
    expect(body.indexOf('--- a/a.txt')).toBeLessThan(
      body.indexOf('--- a/b.txt'),
    );
  });

  it('is that of the old name while a renamed file is staged and not committed', async () => {
    const { first, second, third } = renamed();
    const { runner, calls } = countingRunner(ofVersion(testRunner(), '2.56.0'));
    const head = repository.head();
    const list = async (name: string) => {
      calls.length = 0;
      const listed = await listFileHistory(
        ...([runner, worktree(), head, bytes(name), 9] as const),
      );
      return listed.ok && listed.value.entries.map(({ commit }) => commit);
    };
    fs.mkdirSync(path.join(repository.root, 'ä'));
    repository.run(['mv', 'new.txt', 'ä/last.txt']);
    expect(await list('ä/last.txt')).toEqual([third, second, first]);
    const moved = repository.commit('Move');
    repository.run(['mv', 'ä/last.txt', 'end.txt']);
    const now = await listFileHistory(
      ...([runner, worktree(), moved, bytes('end.txt'), 9] as const),
    );
    expect(now.ok && now.value.entries.length).toBe(4);
    // Where git cannot tell, there is only what is known of the name itself.
    const deaf: typeof runner = {
      ...runner,
      run: (wt, args, options) =>
        runner.run(wt, args[0] === 'diff' ? ['diff', 'none'] : args, options),
    };
    const unknown = await listFileHistory(
      ...([deaf, worktree(), moved, bytes('end.txt'), 9] as const),
    );
    expect(unknown).toMatchObject({ value: { entries: [] } });
    repository.run(['reset', '-q', '--hard', head]);
    // Another new file is of no other name.
    repository.write('own.txt', 'something else');
    repository.run(['add', 'own.txt']);
    expect(await list('own.txt')).toEqual([]);
    repository.write('loose.txt', 'x');
    expect(await list('loose.txt')).toEqual([]);
    // One that has a history asks nothing more.
    expect(await list('.mailmap')).toEqual([third]);
    expect(calls).toHaveLength(1);
  });
});
