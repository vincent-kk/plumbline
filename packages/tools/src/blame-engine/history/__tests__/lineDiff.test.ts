// filid:contract AC-history-line-diff
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { LINE_TEXT_MAX } from '../constants/lineDiff';
import { readLineDiff } from '../lib/readLineDiff';
import type { ReadOptions } from '../types/history';

const NAME = 'a file.txt';

describe('a line before and after its commit', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());

  /** Asks about a line of a commit; `before` is the commit and the path of the other side. */
  const ask = (
    commit: string,
    line: number,
    before?: readonly [commit: string, name?: string],
    {
      name = NAME,
      of = repository,
      ...options
    }: ReadOptions & {
      name?: string;
      of?: TestRepository;
    } = {},
  ) =>
    readLineDiff(
      testRunner(),
      of.worktree(),
      {
        commit,
        path: Buffer.from(name),
        line,
        ...(before && {
          previous: { commit: before[0], path: Buffer.from(before[1] ?? NAME) },
        }),
      },
      options,
    );
  const read = async (...asked: Parameters<typeof ask>) => {
    const diff = await ask(...asked);
    if (!diff.ok) {
      throw new Error(diff.error.kind);
    }
    return diff.value;
  };
  /** Writes lines to a file and commits it. */
  const put = (lines: readonly string[], title: string, name = NAME) => {
    repository.write(name, `${lines.join('\n')}\n`);
    return repository.commit(title);
  };

  it('has both sides where the commit wrote it anew', async () => {
    const one = put(['1', '2', '3'], 'One');
    const two = put(['1', '  two', '3'], 'Two');
    expect(await read(two, 2, [one])).toEqual({ removed: '2', added: '  two' });
  });

  it('has one side where the commit put it between others, or added the file', async () => {
    const one = put(['1', '3'], 'One');
    const two = put(['1', '2', '3'], 'Two');
    expect(await read(two, 2, [one])).toEqual({ added: '2' });
    expect(await read(one, 2)).toEqual({ added: '3' });
    expect(await read(one, 9)).toBeUndefined();
  });

  it('is paired by its position in the change, and with none when there are fewer', async () => {
    const one = put(['a', 'b1', 'b2', 'c'], 'One');
    const two = put(['a', 'x1', 'x2', 'x3', 'c'], 'Two');
    expect(await read(two, 2, [one])).toEqual({ removed: 'b1', added: 'x1' });
    expect(await read(two, 3, [one])).toEqual({ removed: 'b2', added: 'x2' });
    expect(await read(two, 4, [one])).toEqual({ added: 'x3' });
  });

  it('is found in the change that holds it, among others and under both names', async () => {
    const lines = Array.from({ length: 40 }, (_, at) => `line ${at}`);
    const one = put(lines, 'One');
    const odd = '한글 이름.txt';
    repository.run(['mv', NAME, odd]);
    const changed = ['new', ...lines];
    changed[20] = 'twenty';
    changed[35] = 'thirty-five';
    const two = put(changed, 'Two', odd);
    expect(await read(two, 21, [one], { name: odd })).toEqual({
      removed: 'line 19',
      added: 'twenty',
    });
    expect(await read(two, 1, [one], { name: odd })).toEqual({ added: 'new' });
  });

  it('is told against the parent that is named, for a merge that wrote it', async () => {
    put(['1', '2', '3'], 'One');
    repository.run(['checkout', '-q', '-b', 'side']);
    const side = put(['1', 'side', '3'], 'Side');
    repository.run(['checkout', '-q', 'main']);
    const main = put(['1', 'main', '3'], 'Main');
    repository.run(['merge', '-q', 'side'], { allowFail: true });
    const merge = put(['1', 'both', '3'], 'Merge');
    expect(await read(merge, 2, [main])).toEqual({
      removed: 'main',
      added: 'both',
    });
    expect(await read(merge, 2, [side])).toEqual({
      removed: 'side',
      added: 'both',
    });
  });

  it('is there for every line that blame gives to a commit with one before it', async () => {
    put(['{', '  a();', '}', '', '{', '  b();', '}'], 'One');
    put(
      ['{', '  a();', '}', '', '{', '  x();', '}', '', '{', '  b();', '}'],
      'Two',
    );
    put(
      [
        'if (y) {',
        '    a();',
        '}',
        '',
        '{',
        '  x(1);',
        '}',
        '{',
        '  b();',
        '}',
      ],
      'Three',
    );
    const blamed = repository
      .text(['blame', '-w', '-M', '--line-porcelain', 'HEAD', '--', NAME])
      .split(/\n(?=[0-9a-f]{40} )/);
    let compared = 0;
    for (const entry of blamed) {
      const [commit = '', line = ''] = entry.split(' ');
      const previous = /^previous ([0-9a-f]{40}) /m.exec(entry)?.[1];
      if (previous !== undefined) {
        const text = /^\t(.*)$/m.exec(entry)?.[1];
        const diff = await read(commit, Number(line), [previous]);
        expect(diff?.added, entry).toBe(text);
        compared += 1;
      }
    }
    expect(compared).toBeGreaterThan(3);
  });

  it('is told against the file on the disk for a line that is not committed', async () => {
    const one = put(['1', '2', '3'], 'One');
    const odd = '[한글] 이름.txt';
    repository.run(['mv', NAME, odd]);
    repository.write(odd, '1\ntwo\n3\nfour\n');
    const zeros = '0'.repeat(40);
    const of = (line: number) => read(zeros, line, [one], { name: odd });
    expect(await of(2)).toEqual({ removed: '2', added: 'two' });
    expect(await of(4)).toEqual({ added: 'four' });
    expect(await of(1)).toBeUndefined();
  });

  it('is none for a line the commit left as it was, or only moved in', async () => {
    const one = put(['1', '2', '3'], 'One');
    const two = put(['1', '    2', 'three'], 'Two');
    expect(await read(two, 1, [one])).toBeUndefined();
    expect(await read(two, 2, [one])).toBeUndefined();
  });

  it('is cut when it is very long, and has no end of a line', async () => {
    repository.write(NAME, 'old\r\nlast');
    const one = repository.commit('One');
    repository.write(NAME, `${'가'.repeat(LINE_TEXT_MAX + 1)}\r\nend`);
    const two = repository.commit('Two');
    expect(await read(two, 1, [one])).toEqual({
      removed: 'old',
      added: '가'.repeat(LINE_TEXT_MAX),
    });
    expect(await read(two, 2, [one])).toEqual({
      removed: 'last',
      added: 'end',
    });
  });

  it('takes no text of a line for a head of a change', async () => {
    const one = put(['@@ -1 +1 @@', '-- x', '++ y'], 'One');
    const two = put(['@@ -2 +2 @@', '--- x', '+++ y'], 'Two');
    expect(await read(two, 1, [one])).toEqual({
      removed: '@@ -1 +1 @@',
      added: '@@ -2 +2 @@',
    });
    expect(await read(two, 3, [one])).toEqual({
      removed: '++ y',
      added: '+++ y',
    });
  });

  it("does not follow the user's settings, and starts no tool of the user", async () => {
    const marker = repository.sibling('external-ran');
    const tool = repository.sibling('external.sh');
    fs.writeFileSync(tool, `#!/bin/sh\ntouch "${marker}"\ncat "$1"\n`, {
      mode: 0o755,
    });
    repository.write('.gitattributes', '*.txt diff=upper\n');
    const one = put(['1', '2', '3'], 'One');
    const two = put(['1', 'two', '3'], 'Two');
    for (const [key, value] of [
      ['diff.external', tool],
      ['diff.upper.textconv', tool],
      ['diff.noprefix', 'true'],
      ['diff.context', '9'],
      ['diff.interHunkContext', '9'],
      ['diff.wordRegex', '.'],
      ['diff.algorithm', 'patience'],
      ['color.ui', 'always'],
    ] as const) {
      repository.run(['config', key, value]);
    }
    expect(await read(two, 2, [one])).toEqual({ removed: '2', added: 'two' });
    expect(fs.existsSync(marker)).toBe(false);
  });

  it('is fetched in a partial clone only when the caller says so', async () => {
    const one = put(['1'], 'One');
    const two = put(['2'], 'Two');
    put(['3'], 'Three');
    repository.run(['config', 'uploadpack.allowFilter', 'true']);
    const url = `file://${repository.root}`;
    repository.run([
      ...['clone', '-q', '--filter=blob:none', url],
      repository.sibling('partial'),
    ]);
    const of = repository.adopt('partial');
    const folder = path.join(of.root, '.git/objects/pack');
    const packs = () => fs.readdirSync(folder).length;
    const before = packs();
    for (const asked of [
      ask(two, 1, [one], { of }),
      ask(two, 1, undefined, { of }),
    ]) {
      expect(await asked).toMatchObject({ ok: false });
    }
    expect(packs()).toBe(before);
    expect(await read(two, 1, [one], { of, mayFetch: true })).toEqual({
      removed: '1',
      added: '2',
    });
  });

  it('is asked for only with whole ids and a line, and can be cancelled', async () => {
    const one = put(['1'], 'One');
    const two = put(['2'], 'Two');
    expect(await ask(two, 1, [one], { signal: AbortSignal.abort() })).toEqual({
      ok: false,
      error: { kind: 'cancelled' },
    });
    for (const forged of ['HEAD', '--all', 'a'.repeat(39)]) {
      await expect(ask(forged, 1), forged).rejects.toThrow(TypeError);
      await expect(ask(two, 1, [forged]), forged).rejects.toThrow(TypeError);
    }
    for (const line of [0, -1, 1.5, NaN]) {
      await expect(ask(two, line), String(line)).rejects.toThrow(TypeError);
    }
  });
});
