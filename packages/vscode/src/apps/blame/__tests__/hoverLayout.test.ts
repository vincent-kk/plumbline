// filid:contract AC-blame-view-hover-layout
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { chooseLayout, type CardRows } from '../lib/hover/card/chooseLayout';
import { frameWidth } from '../lib/hover/card/frameWidth';
import { readLetters } from '../lib/hover/readLetters';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const FULL: CardRows = { title: 2, body: 2, pulls: 3, pullNotes: 0, change: 2 };
const NO_GAP = { hasTitleGap: false };
const NO_RULE = { ...NO_GAP, hasSecondRule: false };
const SHORT = { ...NO_RULE, isPullsShort: true };
const NO_CHANGE = { ...SHORT, hasChange: false };
const lettersOf = (line: number) => ({ size: line / 1.5, line });

describe('what gives way in a closed hover', () => {
  it.each([
    ['nothing', { ...FULL, title: 1 }, 18, {}],
    [
      'the gap below the author',
      { ...FULL, title: 1, pullNotes: 1 },
      17.5,
      NO_GAP,
    ],
    ['then the rule above the change', FULL, 18, NO_RULE],
    ['then the other pull requests', FULL, 21, SHORT],
    ['then the change', FULL, 24, NO_CHANGE],
    [
      'then the second line of the message',
      { ...FULL, title: 4 },
      24,
      { ...NO_CHANGE, bodyCount: 1 },
    ],
  ] as const)('is %s', (_name, rows, line, less) => {
    expect(chooseLayout(rows, line + 5, lettersOf(line))).toEqual({
      hasTitleGap: true,
      hasSecondRule: true,
      isPullsShort: false,
      hasChange: true,
      bodyCount: 2,
      ...less,
    });
  });

  it('is no place for a change that is not known', () => {
    const none = { ...FULL, title: 1, change: 0 };
    expect(chooseLayout(none, 23, lettersOf(18)).hasChange).toBe(false);
  });
});

describe('the letters of the hover', () => {
  afterEach(() => void vi.restoreAllMocks());

  it.each([
    [{}, { size: 12, line: 18 }],
    [{ fontSize: 15 }, { size: 15, line: 23 }],
    [
      { fontSize: 14, lineHeight: 1.6 },
      { size: 14, line: 22 },
    ],
    [
      { fontSize: 14, lineHeight: 8 },
      { size: 14, line: 8 },
    ],
    [{ lineHeight: 25 }, { size: 12, line: 25 }],
  ])('are those of the editor with %j', (settings, letters) => {
    const read = vi
      .spyOn(vscode.workspace, 'getConfiguration')
      .mockReturnValue({
        get: (name: string, usual: unknown) =>
          (settings as Record<string, unknown>)[name] ?? usual,
      } as unknown as vscode.WorkspaceConfiguration);
    const document = new FakeDocument('/repo/a.md', '');
    expect(readLetters(document, 1.5)).toEqual(letters);
    // A language may have a size of its own.
    expect(read).toHaveBeenCalledWith('editor', document);
  });

  it('decide the width of its lines, up to the widest hover', () => {
    expect(frameWidth({ size: 12, line: 18 })).toBe(40);
    expect(frameWidth({ size: 36.5, line: 50 })).toBe(20);
  });
});
