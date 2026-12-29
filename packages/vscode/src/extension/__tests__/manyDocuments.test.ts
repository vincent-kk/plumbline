// filid:contract AC-extension-many-documents
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { REVISION_KIND } from '#vscode/tools/revisions/constants/revisionKinds';
import { revisionUri } from '#vscode/tools/revisions/lib/documents/revisionUri';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import {
  fire,
  resetHost,
  showEditors,
  workspace,
} from '#vscode/__tests__/helpers/fakeVscode';
import { createLenses } from '../lib/lenses/createLenses';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const MANY = 5_000;
/** VS Code makes the list of all open documents anew for each question, so a question for each event is too much. */
const FEW = 5;
/** How often one address may be made a text while its document closes, by all listeners together. */
const TEXTS_EACH = 20;

/** Opens as many read-only documents as a large pull request has, and counts what is asked of them. */
function openMany() {
  const counts = { lists: 0, texts: 0 };
  let open = Array.from({ length: MANY }, (_, at) => {
    const uri = revisionUri(
      {
        ...{ kind: REVISION_KIND.file, gitDir: WORKTREE.gitDir },
        ...{ commit: HEAD, path: Buffer.from(`${at}`).toString('hex') },
      },
      `${at}.txt`,
    );
    const text = String(uri);
    const toString = () => {
      counts.texts += 1;
      return text;
    };
    return { uri: { ...uri, toString }, isClosed: false };
  });
  const others = workspace.textDocuments;
  Object.defineProperty(workspace, 'textDocuments', {
    configurable: true,
    get: () => {
      counts.lists += 1;
      return [...others, ...open];
    },
  });
  return {
    counts,
    uris: open.map(({ uri }) => uri as unknown as vscode.Uri),
    /** Closes them as VS Code does: one is out of the list and says that it is closed before anybody hears of it. */
    closeAll: () => {
      for (const one of open) {
        open = open.slice(1);
        fire('closeDocument', { ...one, isClosed: true });
      }
    },
  };
}

describe('the lenses beside thousands of open documents', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    Object.defineProperty(workspace, 'textDocuments', {
      ...{ configurable: true, writable: true, value: [] },
    });
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** The lenses with a file in front, in a window whose repositories are not known yet. */
  const setup = () => {
    const register = vi.spyOn(
      vscode.workspace,
      'registerTextDocumentContentProvider',
    );
    const { deps } = fakeDependencies(HEAD);
    const editors = ['a', 'b'].map(
      (name) => new FakeEditor(new FakeDocument(`/repo/${name}.txt`, '1\n2\n')),
    );
    showEditors(editors);
    const lenses = createLenses({
      ...deps,
      locator: { ...deps.locator, known: () => undefined },
    });
    return { editors, lenses, provider: register.mock.calls[0]![1] };
  };

  it('do as much for each document that closes, however many are open', async () => {
    const { lenses, provider } = setup();
    const { closeAll, counts, uris } = openMany();
    for (const uri of uris) {
      await provider.provideTextDocumentContent(
        uri,
        {} as vscode.CancellationToken,
      );
    }
    Object.assign(counts, { lists: 0, texts: 0 });
    closeAll();
    await vi.advanceTimersByTimeAsync(1000);
    expect(counts.lists).toBeLessThanOrEqual(FEW);
    expect(counts.texts).toBeLessThanOrEqual(TEXTS_EACH * MANY);
    lenses.dispose();
  });

  it('do not look through them when the user goes to another editor or line', async () => {
    const { editors, lenses } = setup();
    const { counts } = openMany();
    await vi.advanceTimersByTimeAsync(1000);
    Object.assign(counts, { lists: 0, texts: 0 });
    for (let step = 0; step < 100; step += 1) {
      const textEditor = editors[step % 2]!;
      vscode.window.activeTextEditor = textEditor;
      fire('visibleEditors', editors);
      fire('activeEditor', textEditor);
      fire('selection', { textEditor });
      // Long enough for what waits until the cursor rests.
      await vi.advanceTimersByTimeAsync(200);
    }
    expect(counts.lists).toBeLessThanOrEqual(FEW);
    expect(counts.texts).toBeLessThanOrEqual(MANY);
    lenses.dispose();
  });
});
