// filid:contract AC-history-file-text
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { parseFileHistory } from '../lib/utils/parseFileHistory';

const [ONE, TWO] = ['1', '2'].map((digit) => digit.repeat(40));
const entry = (parents: string, commit = '', time = '5') =>
  [parents, commit, 'A', 'a@x', time, 'S'].join('\0') + '\0';
const own = {
  authorName: 'A',
  authorEmail: 'a@x',
  authorTime: 5,
  summary: 'S',
};

it('leaves the paths out where git tells none, and goes on with the next commit', () => {
  const text = `${entry(`${TWO} ${ONE}`, ONE)}${entry('', TWO)}\nA\0a.txt\0`;
  expect(parseFileHistory(Buffer.from(text), 'a.txt')).toEqual([
    { ...own, commit: ONE },
    { ...own, commit: TWO, path: 'a.txt' },
  ]);
});

it('passes over a commit whose time cannot be read, with its paths', () => {
  const text = `${entry(TWO ?? '', ONE, '')}\nR090\0a\0b\0${entry(ONE ?? '', TWO)}\nM\0c\0`;
  expect(parseFileHistory(Buffer.from(text), 'c')).toEqual([
    { ...own, commit: TWO, path: 'c', previous: { commit: ONE, path: 'c' } },
  ]);
});

it('tells a name that git was not asked for, unless it lies below that one', () => {
  const text = `${entry('', ONE)}\nA\0a.txt.old\0${entry('', TWO)}\nA\0a.txt/b\0`;
  expect(parseFileHistory(Buffer.from(text), 'a.txt')).toEqual([
    { ...own, commit: ONE, path: 'a.txt.old' },
    { ...own, commit: TWO },
  ]);
});

it('is empty for no output', () => {
  expect(parseFileHistory(Buffer.alloc(0), 'a.txt')).toEqual([]);
});

it('keeps nothing of the output by the one commit that somebody goes on using', () => {
  setFlagsFromString('--expose-gc');
  const collect = runInNewContext('gc') as () => void;
  const used = () => {
    collect();
    return process.memoryUsage().heapUsed;
  };
  const [reads, bytes] = [100, 100_000];
  const kept: unknown[] = [];
  const before = used();
  for (let at = 0; at < reads; at++) {
    const commit = at.toString(16).padStart(40, '0');
    const text = `${entry(TWO ?? '', commit)}\nM\0a.txt\0${'x'.repeat(bytes)}`;
    kept.push(parseFileHistory(Buffer.from(text), 'a.txt')[0]?.commit);
  }
  expect(used() - before).toBeLessThan((reads * bytes) / 5);
  expect(kept).toHaveLength(reads);
});
