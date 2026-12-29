// filid:contract AC-history-lines
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readLineHistory } from '../lib/readLineHistory';
import type { LineChange, LineRange } from '../types/history';

const NAME = 'f.ts';

describe('the commits that changed any of several lines', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  const put = (lines: readonly string[], title: string) => {
    repository.write(NAME, `${lines.join('\n')}\n`);
    return repository.commit(title);
  };
  const read = async (range: LineRange, limit = 50, of = repository) => {
    const told: string[][] = [];
    const place = { commit: of.head(), path: Buffer.from(NAME), ...range };
    const history = await readLineHistory(
      testRunner(),
      of.worktree(),
      place,
      limit,
      {
        onEntries: (soFar) => told.push(soFar.map(({ summary }) => summary)),
      },
    );
    if (!history.ok) {
      throw new Error(history.error.kind);
    }
    return { ...history.value, told };
  };
  const titles = (entries: readonly LineChange[]) =>
    entries.map(({ summary }) => summary);

  it('are those of each line, and one that only deleted some', async () => {
    put(['top', 'f(', 'a', 'b', 'c', ')', 'end'], 'All');
    put(['top', 'f(', 'a', 'B', 'c', ')', 'end'], 'Second');
    put(['top', 'f(', 'a', 'B', 'c', ')', 'END'], 'Below');
    put(['TOP', 'f(', 'A', 'B', 'c', ')', 'END'], 'First');
    put(['TOP', 'new', 'f(', 'A', 'B', ')', 'END'], 'Deletes');
    put(['TOP', 'NEW', 'f(', 'A', 'B', ')', 'END'], 'Above');
    const { entries, truncated } = await read({ line: 3, lastLine: 6 });
    expect(titles(entries)).toEqual(['Deletes', 'First', 'Second', 'All']);
    expect(truncated).toBe(false);
    // The place of each is that of what changed.
    expect(entries.map(({ line, previous }) => [line, previous?.line])).toEqual(
      [
        ...[
          [6, 5],
          [3, 3],
          [4, 4],
          [2, undefined],
        ],
      ],
    );
    // One line has fewer.
    expect(titles((await read({ line: 5 })).entries)).toEqual([
      'Second',
      'All',
    ]);
  });

  it('are told while git goes on, and never more than the limit', async () => {
    const fields = (title: string) =>
      ['', 'p', 'a'.repeat(40), 'A', 'a@x.invalid', '1', title].join('\0');
    const patch = '\n\n--- a/f\n+++ b/f\n@@ -1,1 +1,1 @@\n-0\n+1\n';
    const whole = ['1', '2', '3'].map((one) => fields(one) + patch).join('');
    let heard: readonly (readonly string[])[] = [];
    const seen: number[] = [];
    // One byte after the other, so that every mark is cut somewhere.
    const stream = async function* () {
      for (const byte of Buffer.from(whole)) {
        yield Buffer.from([byte]);
        seen.push(heard.length);
      }
    };
    const history = await readLineHistory(
      ...([{ stream }, repository.worktree()] as const),
      { commit: 'a'.repeat(40), path: Buffer.from(NAME), line: 1, lastLine: 2 },
      2,
      { onEntries: (soFar) => (heard = [...heard, titles(soFar)]) },
    );
    expect(heard).toEqual([['1'], ['1', '2'], ['1', '2']]);
    // The first came as soon as the second began.
    expect(seen.indexOf(1)).toBe(fields('1').length + patch.length);
    expect(history).toMatchObject({
      ok: true,
      value: { entries: [{ line: 1 }, { line: 1 }], truncated: true },
    });
  });

  it('are told no more once the read was ended', async () => {
    const ended = new AbortController();
    const fields = ['', '', 'a'.repeat(40), 'A', 'a@x.invalid', '1', 'One'];
    // It was made without a parent, so that a file is looked into before it is told.
    const stream = async function* () {
      yield Buffer.from(`${fields.join('\0')}\n${fields.join('\0')}\n`);
    };
    const heard: unknown[] = [];
    const reading = readLineHistory(
      ...([{ stream }, repository.worktree()] as const),
      { commit: 'a'.repeat(40), path: Buffer.from(NAME), line: 1 },
      5,
      { signal: ended.signal, onEntries: (soFar) => heard.push(soFar) },
    );
    await Promise.resolve();
    ended.abort();
    await reading;
    expect(heard).toEqual([]);
  });

  it('say where a shallow clone was cut, before git has ended too', async () => {
    put(['1', '2'], 'One');
    put(['1', 'two'], 'Two');
    put(['one', 'two'], 'Three');
    const url = `file://${repository.root}`;
    const clone = repository.sibling('shallow');
    repository.run(['clone', '-q', '--depth=2', url, clone]);
    const of = repository.adopt('shallow');
    const { entries, told } = await read({ line: 1, lastLine: 2 }, 50, of);
    expect(entries.map((one) => [one.summary, one.parentIsMissing])).toEqual([
      ...[
        ['Three', undefined],
        ['Two', true],
      ],
    ]);
    expect(told.at(-1)).toEqual(['Three', 'Two']);
  });

  it('are none when a line is no number, or not there', async () => {
    put(['1', '2'], 'One');
    for (const lastLine of [0, 1.5, Number.NaN]) {
      await expect(read({ line: 1, lastLine })).rejects.toThrow(TypeError);
    }
    await expect(read({ line: 5, lastLine: 9 })).rejects.toThrow('fatal');
  });
});
