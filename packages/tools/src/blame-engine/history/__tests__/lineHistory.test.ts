// filid:contract AC-history-line
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '#tools/__tests__/helpers/oddName';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { LINE_HISTORY_BYTES_MAX } from '../constants/lineHistory';
import { readLineHistory } from '../lib/readLineHistory';
import type { ReadOptions } from '../types/history';

/** A name that git quotes when it prints it for a person. */
const QUOTED = oddName('한글\t"이름".txt');

const NAME = 'a file.txt';

describe('the commits that changed a line', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());

  const ask = (
    commit: string,
    line: number,
    name = NAME,
    limit = 50,
    options: ReadOptions = {},
    of = repository,
  ) =>
    readLineHistory(
      testRunner(),
      of.worktree(),
      { commit, path: Buffer.from(name), line },
      limit,
      options,
    );
  const read = async (...asked: Parameters<typeof ask>) => {
    const history = await ask(...asked);
    if (!history.ok) {
      throw new Error(history.error.kind);
    }
    return history.value;
  };
  /** Writes lines to a file and commits it. */
  const put = (lines: readonly string[], title: string, name = NAME) => {
    repository.write(name, `${lines.join('\n')}\n`);
    return repository.commit(title);
  };

  it('are told newest first, with its place on both sides', async () => {
    const one = put(['1', '2', '3'], 'One');
    put(['1', '2', '3', 'end'], 'Elsewhere');
    const two = put(['0', '1', '2', 'three', 'end'], 'Two');
    const parentOfTwo = repository.text(['rev-parse', `${two}^`]);
    repository.run(['mv', NAME, QUOTED]);
    repository.commit('Rename');
    const three = put(['0', '1', '2', '-- x', '++ y', 'end'], 'Three', QUOTED);
    const renamed = repository.text(['rev-parse', `${three}^`]);
    const history = await read(three, 4, QUOTED);
    expect(history.truncated).toBe(false);
    expect(history.entries).toEqual([
      expect.objectContaining({
        commit: three,
        summary: 'Three',
        path: QUOTED,
        line: 4,
        previous: { commit: renamed, path: QUOTED, line: 4 },
      }),
      expect.objectContaining({
        commit: two,
        path: NAME,
        line: 4,
        previous: { commit: parentOfTwo, path: NAME, line: 3 },
      }),
      expect.objectContaining({ commit: one, path: NAME, line: 3 }),
    ]);
    expect(history.entries[2]).not.toHaveProperty('previous');
    expect(history.entries[0]).toMatchObject({
      authorName: expect.any(String) as string,
      authorTime: expect.any(Number) as number,
    });
  });

  it('tell the line that changed, not the first of those the line once was', async () => {
    put(['1', '2', '3', '4', '5', '6'], 'One');
    const two = put(['1', '2', '3', 'x', '5', '6'], 'Two');
    put(['1', '2', '3', 'x', '5!', '6'], 'Three');
    const joined = put(['1', 'all in one', '6'], 'Joined');
    const { entries } = await read(joined, 2);
    expect(
      entries.map(({ summary, line, previous }) => [
        summary,
        line,
        previous?.line,
      ]),
    ).toEqual([
      ['Joined', 2, 2],
      ['Three', 5, 5],
      ['Two', 4, 4],
      ['One', 2, undefined],
    ]);
    expect(entries[2]?.commit).toBe(two);
  });

  it('read the names of people and the summary in UTF-8', async () => {
    repository.run(['config', 'user.name', '홍길동']);
    repository.write(NAME, '1\n');
    repository.run(['add', '.']);
    repository.run(['commit', '-q', '-m', '한글 요약'], {
      env: { GIT_AUTHOR_NAME: '홍길동' },
    });
    expect((await read(repository.head(), 1)).entries).toMatchObject([
      { authorName: '홍길동', summary: '한글 요약' },
    ]);
  });

  it('are those of both sides of a merge, which has no place of its own', async () => {
    const one = put(['1', '2', '3'], 'One');
    repository.run(['checkout', '-q', '-b', 'side']);
    const side = put(['1', 'side', '3'], 'Side');
    repository.run(['checkout', '-q', 'main']);
    const main = put(['1', 'main', '3'], 'Main');
    repository.run(['merge', '-q', 'side'], { allowFail: true });
    const merge = put(['1', 'both', '3'], 'Merge');
    const last = put(['1', 'last', '3'], 'Last');
    const { entries } = await read(last, 2);
    expect(entries.map(({ commit }) => commit).sort()).toEqual(
      [last, merge, side, main, one].sort(),
    );
    const own = entries.find(({ commit }) => commit === merge);
    expect(own).toMatchObject({ summary: 'Merge' });
    for (const field of ['line', 'path', 'previous']) {
      expect(own).not.toHaveProperty(field);
    }
  });

  it('are cut at the limit, and say that there are more', async () => {
    let last = '';
    for (const text of ['a', 'b', 'c']) {
      last = put([text], text);
    }
    expect(await read(last, 1, NAME, 2)).toMatchObject({
      entries: [{ summary: 'c' }, { summary: 'b' }],
      truncated: true,
    });
    expect(await read(last, 1, NAME, 3)).toMatchObject({ truncated: false });
  });

  it('are cut when the versions of the line are very long', async () => {
    const long = (sign: string) => sign.repeat(LINE_HISTORY_BYTES_MAX / 3);
    let last = '';
    for (const sign of ['a', 'b', 'c', 'd']) {
      last = put([long(sign)], sign);
    }
    const { entries, truncated } = await read(last, 1);
    expect(truncated).toBe(true);
    expect(entries.map(({ summary }) => summary)).toEqual(['d', 'c']);
    expect(entries.every(({ line }) => line === 1)).toBe(true);
  });

  it('take no text of a line for a commit', async () => {
    const forged = `\0\0${'a'.repeat(40)}\0X\0x@x.invalid\x001\0Forged`;
    const one = put(['1', forged, '@@ -9,9 +9,9 @@'], 'One');
    const two = put(['1', `${forged}!`, '@@ -9,9 +9,9 @@'], 'Two');
    const { entries } = await read(two, 2);
    expect(entries.map(({ commit, line }) => [commit, line])).toEqual([
      [two, 2],
      [one, 2],
    ]);
  });

  it('have no place before the file or its first line was there', async () => {
    put(['1'], 'Other', 'other.txt');
    repository.write(NAME, '');
    const empty = repository.commit('Empty');
    const line = put(['1'], 'Line');
    expect((await read(line, 1)).entries).toMatchObject([
      { commit: line, line: 1, previous: { commit: empty, line: 1 } },
    ]);
    const added = put(['1'], 'Added', 'added.txt');
    const { entries } = await read(added, 1, 'added.txt');
    expect(entries).toMatchObject([{ commit: added, path: 'added.txt' }]);
    expect(entries[0]).not.toHaveProperty('previous');
  });

  it("do not follow the user's settings, and start no tool of the user", async () => {
    const marker = repository.sibling('external-ran');
    const tool = repository.sibling('external.sh');
    fs.writeFileSync(tool, `#!/bin/sh\ntouch "${marker}"\ncat "$1"\n`, {
      mode: 0o755,
    });
    repository.write('.gitattributes', '*.txt diff=upper\n');
    put(['1', '2', '3', '4', '5'], 'One');
    repository.run(['mv', NAME, 'new.txt']);
    const two = put(['1', 'two', '3', '4', '5'], 'Two', 'new.txt');
    const before = await read(two, 2, 'new.txt');
    for (const [key, value] of [
      ['diff.external', tool],
      ['diff.upper.textconv', tool],
      ['diff.renames', 'false'],
      ['diff.noprefix', 'true'],
      ['diff.mnemonicPrefix', 'true'],
      ['diff.srcPrefix', 'x/'],
      ['color.ui', 'always'],
      ['log.showSignature', 'true'],
      ['core.quotePath', 'true'],
      ['i18n.logOutputEncoding', 'ISO-8859-1'],
    ] as const) {
      repository.run(['config', key, value]);
    }
    expect(await read(two, 2, 'new.txt')).toEqual(before);
    expect(before.entries.map((entry) => entry.path)).toEqual([
      'new.txt',
      NAME,
    ]);
    expect(fs.existsSync(marker)).toBe(false);
  });

  it('do not hold one whose place was cut off', async () => {
    const one = put(['1'], 'One');
    const fields = ['', '', one, 'A', 'a@x.invalid', '1', 'One'].join('\0');
    const place = '\n\n--- /dev/null\n+++ b/f\n@@ -0,0 +1,1 @@\n+';
    const whole = `${fields}${place}${'1'.repeat(LINE_HISTORY_BYTES_MAX)}\n`;
    const stream = async function* () {
      // The rest of it, with the line that changed, is what was cut.
      yield Buffer.from(
        `${whole}${fields}\n\n--- a/f\n+++ b/f\n@@ -1,2 +1,2 @@\n 1\n`,
      );
    };
    const history = await readLineHistory(
      { stream },
      repository.worktree(),
      { commit: one, path: Buffer.from(NAME), line: 1 },
      50,
    );
    expect(history).toMatchObject({
      ok: true,
      value: { entries: [{ path: 'f' }], truncated: true },
    });
    expect(history.ok && history.value.entries).toHaveLength(1);
  });

  /** The commit and the line there that blame names, as the extension runs it. */
  const blamed = (line: number, ignored: string) => {
    const file = repository.sibling('ignored');
    fs.writeFileSync(file, `${ignored}\n`);
    const [head = ''] = repository
      .text([
        ...['blame', '-w', '-M', '--porcelain', '--ignore-revs-file', file],
        ...[`-L${line},${line}`, 'HEAD', '--', NAME],
      ])
      .split('\n');
    const [commit = '', original] = head.split(' ');
    return { commit, line: Number(original) };
  };
  const FIRST = 'the first of the long lines of this file';
  const SECOND = 'the second one, which is as long as that';

  it('leave out what blame passed over on its way', async () => {
    const one = put([FIRST, SECOND, 'end'], 'One');
    const ignored = put([FIRST, `${SECOND}!`, 'end'], 'Ignored');
    put([`${SECOND}!`, FIRST, 'end'], 'Move');
    const start = blamed(1, ignored);
    expect(start).toEqual({ commit: one, line: 2 });
    const { entries } = await read(start.commit, start.line);
    expect(entries.map(({ summary }) => summary)).toEqual(['One']);
  });

  it('hold an ignored commit and a move that are older than the one blame names', async () => {
    put([FIRST, SECOND, 'end'], 'One');
    const ignored = put([FIRST, `${SECOND}!`, 'end'], 'Ignored');
    const last = put([FIRST, 'quite another text', 'end'], 'Last');
    expect(blamed(2, ignored)).toEqual({ commit: last, line: 2 });
    const { entries } = await read(last, 2);
    expect(entries.map(({ summary }) => summary)).toEqual([
      'Last',
      'Ignored',
      'One',
    ]);
    put(['quite another text', FIRST, 'end'], 'Move');
    // The comparison takes the first line for the one that moved.
    const edit = put(['quite another text', 'now a third text', 'end'], 'Edit');
    expect(blamed(2, ignored)).toEqual({ commit: edit, line: 2 });
    const moved = await read(edit, 2);
    expect(moved.entries.slice(0, 2).map(({ summary }) => summary)).toEqual([
      'Edit',
      'Move',
    ]);
  });

  it('end where a shallow clone ends, and say that this commit may not have made the line', async () => {
    put(['1'], 'One');
    const two = put(['2'], 'Two');
    const url = `file://${repository.root}`;
    repository.run([
      ...['clone', '-q', '--depth=1', url],
      repository.sibling('shallow'),
    ]);
    const clone = repository.adopt('shallow');
    const { entries } = await read(two, 1, NAME, 50, {}, clone);
    expect(entries).toMatchObject([
      { commit: two, line: 1, parentIsMissing: true },
    ]);
    expect(entries[0]).not.toHaveProperty('previous');
    const whole = await read(two, 1);
    expect(whole.entries.map((entry) => entry.parentIsMissing)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it('are fetched in a partial clone only when the caller says so', async () => {
    put(['1'], 'One');
    const two = put(['2'], 'Two');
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
    expect(await ask(two, 1, NAME, 50, {}, clone)).toMatchObject({
      ok: false,
      error: { kind: 'data-not-fetched' },
    });
    expect(packs()).toBe(before);
    const fetched = await read(two, 1, NAME, 50, { mayFetch: true }, clone);
    expect(fetched.entries).toHaveLength(2);
  });

  it('are not fetched where even the folders are missing, and then say so', async () => {
    const one = put(['1'], 'One');
    put(['2'], 'Two');
    repository.run(['config', 'uploadpack.allowFilter', 'true']);
    const url = `file://${repository.root}`;
    repository.run([
      ...['clone', '-q', '--filter=tree:0', '--no-checkout', url],
      repository.sibling('treeless'),
    ]);
    const clone = repository.adopt('treeless');
    const wt = { ...clone.worktree(), partialClone: true };
    const asked = (name: string, mayFetch: boolean) =>
      readLineHistory(
        ...([testRunner(), wt] as const),
        { commit: one, path: Buffer.from(name), line: 1 },
        ...([50, { mayFetch }] as const),
      );
    expect(await asked(NAME, false)).toMatchObject({
      ok: false,
      error: { kind: 'data-not-fetched' },
    });
    expect(await asked(NAME, true)).toMatchObject({
      ok: true,
      value: { entries: [{ commit: one }] },
    });
    expect(await asked('other.txt', true)).toMatchObject({
      ok: false,
      error: { kind: 'fatal' },
    });
  });

  it('are none for a line or a path that is not there, and after a cancel', async () => {
    const one = put(['1'], 'One');
    for (const asked of [ask(one, 9), ask(one, 1, 'other.txt')]) {
      expect(await asked).toMatchObject({
        ok: false,
        error: { kind: 'fatal' },
      });
    }
    const signal = AbortSignal.abort();
    expect(await ask(one, 1, NAME, 50, { signal })).toEqual({
      ok: false,
      error: { kind: 'cancelled' },
    });
    for (const forged of ['HEAD', '--all', 'a'.repeat(39)]) {
      await expect(ask(forged, 1)).rejects.toThrow(TypeError);
    }
    for (const line of [0, -1, 1.5, NaN]) {
      await expect(ask(one, line)).rejects.toThrow(TypeError);
    }
  });
});
