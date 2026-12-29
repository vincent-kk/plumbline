// filid:contract AC-blame-view-bands
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { PALETTE } from '#vscode/tools/palette';
import { bandImage } from '../lib/fileBlame/bandImage';
import { createBandTypes } from '../lib/fileBlame/createBandTypes';
import { createFileBlameLens } from '../lib/fileBlame/createFileBlameLens';
import type { DocumentRecord } from '../types/documentRecord';
import { contrastOf } from './helpers/contrastOf';
import {
  answerOf,
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const A = 'a'.repeat(40);
/** What is behind the text of an editor, and behind the line of the cursor where that is another color. */
const BACKGROUNDS = {
  dark: ['#1f1f1f', '#121314', '#242526'],
  light: ['#ffffff', '#f0f0f0'],
  highContrast: ['#000000'],
  highContrastLight: ['#ffffff'],
};
const { Light, Dark, HighContrast, HighContrastLight } = vscode.ColorThemeKind;

/** What each type made by `make` was created with. */
const optionsOf = (make: () => unknown) => {
  const made = vi.spyOn(vscode.window, 'createTextEditorDecorationType');
  make();
  const options = made.mock.calls.map(([given]) => given);
  made.mockRestore();
  return options;
};

describe('the look of the bands', () => {
  afterEach(resetHost);

  it('fills the height of a line at the right of the column', () => {
    expect(decodeURIComponent(bandImage('#ffa752', false))).toBe(
      'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" fill="#ffa752">' +
        '<rect x="100%" y="0%" width="4" height="100%" transform="translate(-7)"/></svg>',
    );
  });

  it('leaves the same gap inside a line and between two lines of a broken band', () => {
    const pieces = [
      ...bandImage('#4da3ff', true).matchAll(
        /y%3D%22(\d+)%25%22.*?height%3D%22(\d+)%25%22/g,
      ),
    ].map(([, from, height]) => [Number(from), Number(from) + Number(height)]);
    expect(pieces).toHaveLength(2);
    const [[top, middle], [below, bottom]] = pieces as [
      [number, number],
      [number, number],
    ];
    expect(below - middle).toBeGreaterThan(0);
    expect(100 - bottom + top).toBe(below - middle);
  });

  it.each([
    ['dark', Dark, PALETTE.dark],
    ['light', Light, PALETTE.light],
    ['dark high contrast', HighContrast, PALETTE.highContrast],
    ['light high contrast', HighContrastLight, PALETTE.highContrastLight],
  ])(
    'draws the ages, newest first, and uncommitted lines in the colors of a %s theme',
    (_name, kind, { apart, shades }) => {
      const colors = [...shades, apart];
      const options = optionsOf(() => createBandTypes(kind));
      expect(options.map((option) => option.overviewRulerColor)).toEqual(
        colors,
      );
      expect(
        options.map(
          ({ gutterIconPath }) =>
            /fill="(.*?)"/.exec(
              decodeURIComponent(String(gutterIconPath)),
            )?.[1],
        ),
      ).toEqual(colors);
      expect(options.every(({ isWholeLine }) => isWholeLine)).toBe(true);
      expect(
        options.every(
          ({ overviewRulerLane }) =>
            overviewRulerLane === vscode.OverviewRulerLane.Right,
        ),
      ).toBe(true);
    },
  );

  it('can be told from the background at every age', () => {
    for (const [kind, { shades }] of Object.entries(PALETTE)) {
      const behind = BACKGROUNDS[kind as keyof typeof BACKGROUNDS];
      for (const background of behind) {
        const of = (color: string) => contrastOf(color, background);
        const seen = shades.map(of);
        expect(seen, kind).toEqual(seen.toSorted((a, b) => b - a));
        expect(seen.at(-1), kind).toBeGreaterThan(1.5);
      }
    }
  });

  it('draws the shown bands again for another kind of theme only', async () => {
    const editor = new FakeEditor(new FakeDocument('/repo/a.txt', 'x\n'));
    showEditors([editor]);
    const uri = editor.document.uri.toString();
    const record: DocumentRecord = {
      generation: 1,
      shownAt: 0,
      file: { worktree: WORKTREE, path: new Uint8Array() },
      answer: answerOf(A, 1),
    };
    const { deps } = fakeDependencies(A);
    const lens = createFileBlameLens(deps, new Map([[uri, record]]));
    lens.toggle();
    await vi.waitFor(() => expect(editor.drawn).toHaveLength(6));
    const before = editor.drawn.map(({ type }) => type);
    const removals = before.map((type) => vi.spyOn(type, 'dispose'));
    const removed = () => removals.map(({ mock }) => mock.calls.length);

    editor.drawn.length = 0;
    lens.recolor(Dark);
    expect(removed()).toEqual([0, 0, 0, 0, 0, 0]);
    lens.recolor(Light);
    expect(removed()).toEqual([1, 1, 1, 1, 1, 1]);
    await vi.waitFor(() => expect(editor.drawn).toHaveLength(6));
    const after = editor.drawn.map(({ type }) => type);
    expect(after.some((type) => before.includes(type))).toBe(false);

    // Turned off before the names for the new bands are read.
    editor.drawn.length = 0;
    lens.recolor(HighContrast);
    lens.toggle();
    expect(editor.drawn.map(({ ranges }) => ranges)).toEqual(Array(6).fill([]));
  });
});
