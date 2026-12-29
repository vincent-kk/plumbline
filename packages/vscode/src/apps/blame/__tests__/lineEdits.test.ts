// filid:contract AC-blame-view-edits
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { blameLineCount } from '../lib/edits/blameLineCount';
import { contentBytes } from '@plumbline/core/src/tools/blame-engine/lib/edit/contentBytes';
import { moveTable } from '../lib/edits/moveTable';
import { toLineEdits } from '../lib/edits/toLineEdits';
import { fitsDocument } from '../lib/documents/utils/fitsDocument';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const change = (
  start: [number, number],
  end: [number, number],
  text: string,
) => ({
  range: {
    start: { line: start[0], character: start[1] },
    end: { line: end[0], character: end[1] },
  },
  text,
});

describe('edited documents', () => {
  it('moves the table for whole lines inserted at a line start', () => {
    expect(toLineEdits([change([3, 0], [3, 0], 'a\nb\n')])).toEqual([
      { start: 3, removed: 0, inserted: 2 },
    ]);
  });

  it('moves the table for whole lines deleted from line start to line start', () => {
    expect(toLineEdits([change([2, 0], [5, 0], '')])).toEqual([
      { start: 2, removed: 3, inserted: 0 },
    ]);
  });

  it('marks the touched lines of any other change uncommitted', () => {
    expect(toLineEdits([change([4, 2], [4, 6], 'xy')])).toEqual([
      { start: 4, removed: 1, inserted: 1 },
    ]);
    expect(toLineEdits([change([1, 3], [2, 1], 'p\nq\nr')])).toEqual([
      { start: 1, removed: 2, inserted: 3 },
    ]);
  });

  it('counts CRLF as one line break', () => {
    expect(toLineEdits([change([0, 0], [0, 0], 'a\r\nb\r\n')])).toEqual([
      { start: 0, removed: 0, inserted: 2 },
    ]);
  });

  it('applies the changes of one event from the bottom of the document up', () => {
    expect(
      toLineEdits([
        change([1, 0], [1, 0], 'top\n'),
        change([7, 0], [7, 0], 'bottom\n'),
      ]),
    ).toEqual([
      { start: 7, removed: 0, inserted: 1 },
      { start: 1, removed: 0, inserted: 1 },
    ]);
  });

  it('applies the changes of one line from its end, in whatever order they come', () => {
    const above = change([1, 0], [1, 0], 'top\n');
    const typed = change([1, 3], [1, 4], 'x');
    const edits = [
      { start: 1, removed: 1, inserted: 1 },
      { start: 1, removed: 0, inserted: 1 },
    ];
    expect(toLineEdits([typed, above])).toEqual(edits);
    expect(toLineEdits([above, typed])).toEqual(edits);
    // A text in the place of another one, and one put in before it.
    const replaced = change([1, 0], [1, 2], 'x');
    expect(toLineEdits([above, replaced])).toEqual(edits);
  });

  it('gives UTF-8 text its bytes, with a byte order mark when the document has one', () => {
    expect(contentBytes('é\n', 'utf8')).toEqual(
      Uint8Array.from([0xc3, 0xa9, 0x0a]),
    );
    expect(contentBytes('a', 'utf8bom')).toEqual(
      Uint8Array.from([0xef, 0xbb, 0xbf, 0x61]),
    );
  });

  it('gives no bytes for another encoding', () => {
    expect(contentBytes('a', 'utf16le')).toBeUndefined();
    expect(contentBytes('a', 'windows1252')).toBeUndefined();
  });

  it('counts blame lines without the empty line after a final line break', () => {
    expect(blameLineCount(4, true)).toBe(3);
    expect(blameLineCount(4, false)).toBe(4);
    expect(blameLineCount(1, true)).toBe(0);
  });

  it('drops the empty line after a final line break that an edit made', () => {
    const A = 'a'.repeat(40);
    const lines = (count: number) => ({
      commit: A,
      origLine: 1,
      finalLine: 1,
      count,
    });
    const table = { lineCount: 2, groups: [lines(2)] };
    // Enter at the end of 'one\ntwo'; then deleting the text of a last line.
    for (const edit of [
      change([1, 3], [1, 3], '\n'),
      change([1, 0], [1, 3], ''),
    ]) {
      const count = edit.text === '' ? 2 : 3;
      const moved = moveTable(table, [edit], count, true);
      expect(moved?.lineCount).toBe(count - 1);
      expect(moved?.groups[0]).toEqual(lines(1));
    }
  });

  it('takes a table for that of a document only when git counted the same lines', () => {
    for (const [text, counts, encoding] of [
      ['one\ntwo\n', [2]],
      ['one\ntwo', [2]],
      ['one\n\n', [2]],
      ['', [0]],
      ['one\ntwo\n', [2, 3], 'utf16le'],
      ['one\ntwo', [2], 'utf16le'],
      ['one\ntwo\n', [2], 'utf16be'],
    ] as const) {
      const document = new FakeDocument('/a.txt', text, encoding);
      const fits = [0, 1, 2, 3, 4].filter((lines) =>
        fitsDocument(lines, document),
      );
      expect([text, encoding, fits]).toEqual([text, encoding, counts]);
    }
  });

  it('fits what git counts in files of each encoding, and not where lone carriage returns end lines', () => {
    const repository = TestRepository.create();
    onTestFinished(() => repository.dispose());
    repository.write(
      '.gitattributes',
      'converted-* text working-tree-encoding=UTF-16LE-BOM',
    );
    const mark = String.fromCharCode(0xfeff);
    const kinds = [
      ['plain', 'utf8'],
      ['converted', 'utf16le'],
      ['bare', 'utf16le'],
    ] as const;
    const texts = [
      ['ended', 'one\ntwo\nsix\n', true],
      ['open', 'one\ntwo\nsix', true],
      ['windows', 'one\r\ntwo\r\n', true],
      ['returns', 'one\rtwo\rsix\nten\n', false],
    ] as const;
    const files = kinds.flatMap(([kind, encoding]) =>
      texts.map(([name, text, fits]) => {
        const file = `${kind}-${name}`;
        const bytes = encoding === 'utf8' ? text : mark + text;
        repository.write(file, Buffer.from(bytes, encoding));
        return { file, text, encoding, fits };
      }),
    );
    repository.commit('All');
    const found = files.map(({ file, text, encoding }) => {
      const blame = repository.text(['blame', '--line-porcelain', file]);
      const count = blame.match(/^author-time /gm)?.length ?? 0;
      // As VS Code reads it.
      const read = text.replaceAll(/\r\n|\r/g, '\n');
      return [
        file,
        fitsDocument(count, new FakeDocument(file, read, encoding)),
      ];
    });
    expect(found).toEqual(files.map(({ file, fits }) => [file, fits]));
  });

  it('says nothing of the lines of a text that one change has written anew', () => {
    const lines = (count: number) => ({
      ...{ commit: 'a'.repeat(40), origLine: 1, finalLine: 1, count },
    });
    const table = { lineCount: 6, groups: [lines(6)] };
    const moved = (
      start: [number, number],
      end: [number, number],
      text: string,
      count = 6,
    ) => moveTable(table, [change(start, end, text)], count, false);
    // Other line endings, and many replacements that VS Code has joined, which need not reach the first line.
    expect(moved([0, 0], [5, 3], '1\r\n2\r\n3\r\n4\r\n5\r\n6')).toBeUndefined();
    expect(moved([1, 2], [4, 1], 'x\n3\n4\nx')).toBeUndefined();
    // Half of the lines, a letter, and a text of one line.
    expect(moved([1, 2], [3, 1], 'x\n3\nx')?.groups).toHaveLength(3);
    expect(moved([2, 0], [2, 0], 'x')?.groups).toHaveLength(3);
    expect(moved([0, 0], [5, 3], 'x', 1)?.lineCount).toBe(1);
    // Several places are told apart.
    const two = [
      change([4, 0], [5, 1], 'x\ny'),
      change([0, 0], [2, 1], 'x\ny\nz'),
    ];
    expect(moveTable(table, two, 6, false)?.groups).toHaveLength(3);
  });

  it('gives no table when its line count does not fit the document', () => {
    const table = { lineCount: 5, groups: [] };
    expect(
      moveTable(table, [change([0, 0], [0, 0], 'a\n')], 9, false),
    ).toBeUndefined();
  });
});
