// filid:contract AC-vscode-fake-document
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { DOCUMENT_EVENTS } from './documentEvents';
import { FakeDocument } from './fakeDocument';
import { resetHost, showEditors } from './fakeVscode';

vi.mock('vscode', () => import('./fakeVscode'));

/** Types a letter, which makes a clean document dirty. */
const letter = (document: FakeDocument) => document.type('x', [0, 0]);
const twoLetters = async (document: FakeDocument) => {
  await letter(document);
  await letter(document);
};
const nothing = async () => undefined;

/** An act, what was done before it, and its row of the record. */
const ACTS: readonly [
  name: string,
  before: (document: FakeDocument) => Promise<unknown>,
  act: (document: FakeDocument) => Promise<unknown>,
  told: string,
][] = [
  [
    'a letter in a clean file, and one more',
    nothing,
    twoLetters,
    DOCUMENT_EVENTS.letters,
  ],
  [
    'typing back to the saved text',
    letter,
    (one) => one.type('', [0, 0], [0, 1]),
    DOCUMENT_EVENTS.typingBack,
  ],
  [
    'an undo to the clean text',
    letter,
    (one) => one.undo(),
    DOCUMENT_EVENTS.undoToClean,
  ],
  [
    'an undo to a text that is still changed',
    twoLetters,
    (one) => one.undo(),
    DOCUMENT_EVENTS.undoToChanged,
  ],
  [
    'an undo past a save',
    async (one) => {
      await letter(one);
      await one.save();
    },
    (one) => one.undo(),
    DOCUMENT_EVENTS.undoPastSave,
  ],
  [
    'a save of a changed file',
    letter,
    (one) => one.save(),
    DOCUMENT_EVENTS.save,
  ],
  [
    'a save with nothing changed',
    nothing,
    (one) => one.save(),
    DOCUMENT_EVENTS.saveUnchanged,
  ],
  [
    'Revert File on a changed file',
    letter,
    (one) => one.revert(),
    DOCUMENT_EVENTS.revert,
  ],
  [
    'what does nothing, then a file that changes on disk',
    nothing,
    async (one) => {
      await one.revert();
      await one.overwrite('one\ntwo\n');
      await one.overwrite('three\n');
    },
    DOCUMENT_EVENTS.overwrite,
  ],
  [
    'another language in a clean file',
    nothing,
    (one) => one.chooseLanguage('markdown'),
    DOCUMENT_EVENTS.language,
  ],
  [
    'another language in a changed file',
    letter,
    (one) => one.chooseLanguage('markdown'),
    DOCUMENT_EVENTS.languageChanged,
  ],
  [
    'closing a clean file',
    nothing,
    (one) => one.close(),
    DOCUMENT_EVENTS.close,
  ],
  [
    'closing a changed file without saving',
    letter,
    (one) => one.close(),
    DOCUMENT_EVENTS.closeChanged,
  ],
];

describe('the document of the unit tests', () => {
  afterEach(() => {
    vi.useRealTimers();
    resetHost();
  });

  it.each(ACTS)('tells of %s as VS Code does', async (_, before, act, told) => {
    const document = new FakeDocument('/a.txt', 'one\ntwo\n');
    showEditors([{ document }]);
    await before(document);
    const heard: string[] = [];
    const hear = (what: unknown) =>
      heard.push(
        `${what} v${document.version} ${document.isDirty ? 'dirty' : 'clean'}${document.isClosed ? ' closed' : ''}`,
      );
    const { workspace } = vscode;
    workspace.onDidChangeTextDocument(({ contentChanges }) =>
      hear(contentChanges.length),
    );
    workspace.onDidSaveTextDocument(() => hear('save'));
    workspace.onDidCloseTextDocument(() => hear('close'));
    workspace.onDidOpenTextDocument(() => hear('open'));
    await act(document);
    expect(heard.join(', ')).toBe(told);
  });

  it('lets what one event began go on before the next, also when a test holds the time', async () => {
    vi.useFakeTimers();
    const document = new FakeDocument('/a.txt', 'one\n');
    const heard: string[] = [];
    vscode.workspace.onDidChangeTextDocument(async () => {
      heard.push('told');
      await Promise.resolve();
      await Promise.resolve();
      heard.push('done');
    });
    await letter(document);
    expect(heard).toEqual(['told', 'done', 'told', 'done']);
  });

  it('gives each change with its place, by which the text before it becomes the one of now', async () => {
    const document = new FakeDocument('/a.txt', 'one\ntwo\nsix\n');
    const places: unknown[] = [];
    vscode.workspace.onDidChangeTextDocument(({ contentChanges }) =>
      places.push(
        ...contentChanges.map(({ range: { start, end }, text }) => [
          [start.line, start.character, end.line, end.character],
          text,
        ]),
      ),
    );
    await document.type('w\nt', [0, 1], [1, 1]);
    expect(document.getText()).toBe('ow\ntwo\nsix\n');
    await document.undo();
    expect(document.getText()).toBe('one\ntwo\nsix\n');
    await document.type('top\n', [0, 0]);
    await document.revert();
    await document.type('!', [3, 0]);
    await document.revert();
    expect(places).toEqual([
      [[0, 1, 1, 1], 'w\nt'],
      [[0, 1, 1, 1], 'ne\nt'],
      [[0, 0, 0, 0], 'top\n'],
      [[0, 0, 1, 0], ''],
      [[3, 0, 3, 0], '!'],
      [[2, 3, 3, 1], '\n'],
    ]);
  });
});
