// filid:contract AC-commit-message-length
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Change } from '../types/change';
import { shareRoom } from '../lib/texts/shareRoom';
import { messageSetup } from './helpers/messageSetup';

const change = (path: string, lines: readonly string[]): Change => ({
  ...{ path, status: 'modified', lines, more: 0 },
});
/** Changes of ten lines with ten characters each. */
const hunks = (count: number) =>
  Array.from({ length: count }, (_, at) => [
    `@@ -${at} @@`,
    ...Array<string>(9).fill('+23456789'),
  ]).flat();

describe('the room for the changes', () => {
  it('has all of what fits', () => {
    const changes = [change('b', ['@@ -1 @@', '+1']), change('a', [])];
    expect(shareRoom(changes, 100)).toEqual({
      ...{ blocks: ['=== b\n@@ -1 @@\n+1'], shortened: [] },
    });
  });

  it('leaves small files whole and cuts large ones between two changes', () => {
    const changes = [
      ...[change('large', hunks(50)), change('small', hunks(1))],
      change('other', hunks(50)),
    ];
    const { blocks, shortened } = shareRoom(changes, 3_000);
    expect(shortened).toEqual(['large', 'other']);
    expect(blocks.join('\n').length).toBeLessThanOrEqual(3_000);
    expect(blocks[1]).toBe(`=== small\n${hunks(1).join('\n')}`);
    const [large = '', , other = ''] = blocks;
    expect(large.length).toBeGreaterThan(1_200);
    expect(Math.abs(large.length - other.length)).toBeLessThan(120);
    const lines = large.split('\n').slice(1);
    expect(lines.at(-1)).toMatch(/^… \d+ more lines$/);
    expect((lines.length - 1) % 10).toBe(0);
    expect(Number(/\d+/.exec(lines.at(-1) ?? ''))).toBe(500 - lines.length + 1);
  });

  it('has the beginning of a change that is too long by itself', () => {
    const lines = ['@@ -1 @@', ...Array<string>(100).fill('+23456789')];
    const { blocks } = shareRoom([change('a', lines)], 500);
    expect(blocks[0]).toMatch(
      /^=== a\n@@ -1 @@\n(\+23456789\n)+… \d+ more lines$/,
    );
    expect(blocks[0]?.length).toBeLessThanOrEqual(500);
  });

  it('has no slivers of very many files', () => {
    const changes = Array.from({ length: 1_000 }, (_, at) =>
      change(`${at}`, hunks(20)),
    );
    const { blocks, shortened } = shareRoom(changes, 10_000);
    expect(blocks.join('\n').length).toBeLessThanOrEqual(10_000);
    expect(blocks.length).toBeGreaterThan(20);
    expect(blocks.every((block) => block.length > 200)).toBe(true);
    expect(shortened).toHaveLength(1_000);
  });
});

describe('a commit above the limit', () => {
  let made: ReturnType<typeof messageSetup>;
  beforeEach(() => (made = messageSetup()));
  afterEach(() => made.repository.dispose());
  const numbered = (count: number, length = 10) =>
    Array.from({ length: count }, (_, at) => `${at}`.padEnd(length, '.'));
  const text = (lines: readonly string[]) => `${lines.join('\n')}\n`;

  it('sends generated files whole while there is room, and else their names', async () => {
    const { changes, files, repository, write } = made;
    repository.write('pnpm-lock.yaml', text(numbered(5_000)));
    repository.write('a.txt', text(numbered(1_000)));
    await write();
    expect(Object.keys(changes())).toEqual(['a.txt', 'pnpm-lock.yaml']);
    repository.write('pnpm-lock.yaml', text(numbered(10_000)));
    const end = await write();
    expect(Object.keys(changes())).toEqual(['a.txt']);
    expect(changes()['a.txt']).toHaveLength(1_001);
    expect(files()).toContain('added pnpm-lock.yaml +10000 -0 (generated)');
    expect(end).toMatchObject({ value: { shortened: ['pnpm-lock.yaml'] } });
  });

  it('has fewer lines around each change before one is cut', async () => {
    const { changes, repository, write } = made;
    const lines = numbered(10_000, 12);
    repository.write('a.txt', text(lines));
    repository.commit('Begin');
    const changed = lines.map((line, at) => (at % 8 === 4 ? `${line}!` : line));
    repository.write('a.txt', text(changed));
    const end = await write();
    const sent = changes()['a.txt'] ?? [];
    expect(sent.slice(0, 5)).toEqual([
      expect.stringMatching(/^@@ -4,3 \+4,3 @@/),
      ...[` ${lines[3]}`, `-${lines[4]}`, `+${lines[4]}!`, ` ${lines[5]}`],
    ]);
    expect(end).toMatchObject({ ok: true });
  });

  it('is cut to the limit, and says of which files', async () => {
    const { changes, part, repository, write } = made;
    repository.write('a.txt', text(numbered(40_000)));
    repository.write('b.txt', text(numbered(100)));
    repository.write('c.txt', `${'x '.repeat(25_000)}\n`);
    const end = await write();
    expect(part('changes').length).toBeLessThanOrEqual(100_000);
    expect(part('changes').length).toBeGreaterThan(90_000);
    expect(changes()['b.txt']).toHaveLength(101);
    expect(changes()['c.txt']?.[1]).toHaveLength(1_008);
    const sent = changes()['a.txt'] ?? [];
    const more = Number(/\d+/.exec(sent.at(-1) ?? ''));
    expect(sent.length - 1 + more).toBe(40_001);
    expect(end).toMatchObject({ value: { shortened: ['a.txt', 'c.txt'] } });
  });

  it('says so of a file of which only one line was cut, tracked or not', async () => {
    const { repository, write } = made;
    const names = ['long.txt', 'short.txt'];
    const shortened = async () => {
      const end = await write();
      return end.ok ? end.value.shortened : undefined;
    };
    for (const letter of ['x', 'y']) {
      names.forEach((name, at) =>
        repository.write(name, `a\n${`${letter} `.repeat(501 - 2 * at)}\n`),
      );
      expect(await shortened()).toEqual(['long.txt']);
      repository.commit(letter);
    }
  });

  it('lists as many files as there is room for', async () => {
    const { files, part, repository, write } = made;
    for (let at = 0; at < 700; at++) {
      repository.write(`${'long-name'.repeat(5)}/${at}.txt`, 'x\n');
    }
    await write();
    expect(part('files').length).toBeLessThanOrEqual(20_100);
    expect(files().at(-1)).toMatch(/^… \d+ more files$/);
    expect(files().length - 1 + parseInt(files().at(-1)!.slice(2))).toBe(700);
  });
});
