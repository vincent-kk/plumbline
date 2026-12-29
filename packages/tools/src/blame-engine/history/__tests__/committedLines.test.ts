// filid:contract AC-history-committed-lines
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readCommittedLines } from '../lib/readCommittedLines';

const NAME = 'a file.ts';
const LONG = [
  'the first of three long lines here',
  'another line that is long enough',
  'and the third one, as long as they are',
];
const AFTER = ['x', 'y', 'z', 'and more of it', 'end'];

describe('the lines of HEAD that some lines of a text are', () => {
  let repository: TestRepository;
  const COMMITTED = ['top', ...LONG, ...AFTER];
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write(NAME, `${COMMITTED.join('\n')}\n`);
    repository.commit('One');
  });
  afterEach(() => repository.dispose());
  const find = async (
    lines: readonly string[],
    [line, lastLine]: readonly [number, number],
    detectsMoved = false,
    head = repository.head(),
  ) => {
    const text = {
      path: Buffer.from(NAME),
      contents: Buffer.from(lines.join('\n')),
    };
    const found = await readCommittedLines(
      ...([
        testRunner(),
        repository.worktree(),
        { head, line, lastLine, ...text },
      ] as const),
      detectsMoved,
    );
    return found.ok
      ? found.value && [found.value.line, found.value.lastLine]
      : found.error.kind;
  };
  const [one = '', two = '', three = ''] = LONG;

  it.each<[string, string[], [number, number], [number, number] | undefined]>([
    ['nothing was edited', COMMITTED, [2, 4], [2, 4]],
    ['lines came before them', ['a', 'b', ...COMMITTED], [4, 6], [2, 4]],
    [
      'one of them was written again',
      ['top', one, 'mine', three, 'x'],
      [2, 4],
      [2, 4],
    ],
    [
      'one between them was deleted',
      ['top', one, three, 'x', 'end'],
      [2, 3],
      [2, 4],
    ],
    ['the first is new', ['top', 'mine', ...LONG, 'x', 'end'], [2, 3], [2, 2]],
    [
      'only their spaces are others',
      ['top', `  ${one}`, `\t${two}`],
      [2, 3],
      [2, 3],
    ],
    ['all of them are new', ['top', 'mine', 'my own', one], [2, 3], undefined],
  ])('are found when %s', async (_, lines, asked, there) => {
    // The file on the disk says something else: only the text counts.
    repository.write(NAME, 'other\n');
    expect(await find(lines, asked)).toEqual(there);
  });

  it('are those that were moved only when the user wants them to count', async () => {
    const moved = ['top', ...AFTER, one, 'mine', two, three];
    expect(await find(moved, [7, 10])).toBeUndefined();
    expect(await find(moved, [7, 10], true)).toEqual([3, 4]);
    // A copy of a line that stands elsewhere does not make the range wider.
    const copied = [...COMMITTED, 'new', two, three];
    expect(await find(copied, [9, 12], true)).toEqual([9, 9]);
  });

  it('are none that a later commit brought', async () => {
    const head = repository.head();
    const lines = ['top', 'later', ...LONG, 'x', 'end'];
    repository.write(NAME, `${lines.join('\n')}\n`);
    repository.commit('Two');
    expect(await find(lines, [2, 2], false, head)).toBeUndefined();
    expect(await find(lines, [2, 4], false, head)).toEqual([2, 3]);
  });

  it('have the path that they had before the file was renamed', async () => {
    const [head, moved] = [repository.head(), '새 이름.ts'];
    repository.run(['mv', NAME, moved]);
    const contents = Buffer.from(['mine', ...COMMITTED].join('\n'));
    const asked = { head, path: Buffer.from(moved), line: 3, lastLine: 5 };
    const found = await readCommittedLines(
      ...([
        testRunner(),
        repository.worktree(),
        { ...asked, contents },
        false,
      ] as const),
    );
    expect(found).toMatchObject({ ok: true, value: { line: 2, lastLine: 4 } });
    const { path: there } = (found.ok && found.value) || { path: [] };
    expect(Buffer.from(there).toString()).toBe(NAME);
    // Those that stand elsewhere have it too.
    const all = ['top', ...AFTER, ...LONG].join('\n');
    const elsewhere = {
      ...asked,
      line: 7,
      lastLine: 9,
      contents: Buffer.from(all),
    };
    expect(
      await readCommittedLines(
        testRunner(),
        repository.worktree(),
        elsewhere,
        true,
      ),
    ).toEqual({
      ...{
        ok: true,
        value: {
          path: new Uint8Array(Buffer.from(NAME)),
          line: 2,
          lastLine: 4,
        },
      },
    });
  });

  it('are not said to be none when somebody went to another branch meanwhile', async () => {
    repository.write('beside', '1');
    const head = repository.commit('Two');
    repository.run(['checkout', '-q', '-b', 'other', 'HEAD~1']);
    repository.write('other', '1');
    repository.commit('Other');
    expect(await find(COMMITTED, [2, 4], false, head)).toBe('truncated');
  });

  it('are not fetched, and refuse what is no id or no line', async () => {
    repository.run(['config', 'uploadpack.allowFilter', 'true']);
    const url = `file://${repository.root}`;
    const place = repository.sibling('partial');
    repository.run([
      'clone',
      '-q',
      '--filter=blob:none',
      '--no-checkout',
      url,
      place,
    ]);
    const clone = repository.adopt('partial');
    const asked = {
      ...{ head: clone.head(), path: Buffer.from(NAME), line: 1, lastLine: 1 },
      contents: Buffer.from('top\n'),
    };
    const wt = { ...clone.worktree(), partialClone: true };
    expect(await readCommittedLines(testRunner(), wt, asked, true)).toEqual({
      ...{ ok: false, error: { kind: 'deferred-partial-clone' } },
    });
    for (const wrong of [{ head: 'HEAD' }, { line: 0 }, { lastLine: 0.5 }]) {
      const of = { ...asked, ...wrong };
      await expect(
        readCommittedLines(testRunner(), wt, of, true),
      ).rejects.toThrow(TypeError);
    }
  });
});
