// Window check of what VS Code tells of a document when a user changes, saves or closes it. The unit tests have a
// document that tells the same (`helpers/fakeDocument.ts`), which would be wrong unnoticed in another version of VS Code.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { DOCUMENT_EVENTS } from '../helpers/documentEvents';
import { pathInWindow, pause, readUntil } from './windowHelpers';

/** How long after the events of one act no other may come. */
const QUIET_MS = 300;
/** How long after a write VS Code has told of it, when it watched the file by then. */
const WRITTEN_MS = 1_000;

const letter = (editor: vscode.TextEditor) =>
  editor.edit((edit) => edit.insert(new vscode.Position(0, 0), 'x'));
const { executeCommand } = vscode.commands;
/** Reaches no editor in a window without the focus of the keyboard, as in one that is hidden. */
const undo = async () => {
  await executeCommand('workbench.action.focusActiveEditorGroup');
  await executeCommand('undo');
};
const revert = () => executeCommand('workbench.action.files.revert');
const close = () =>
  executeCommand('workbench.action.revertAndCloseActiveEditor');
// The document's own `save` asks VS Code for nothing while it is clean.
const save = () => executeCommand('workbench.action.files.save');
const nothing = async () => undefined;

type Act = (editor: vscode.TextEditor) => PromiseLike<unknown>;
/** What is done before an act, and the act. The rows that are missing are of the same kind as others. */
const ACTS: Partial<
  Record<keyof typeof DOCUMENT_EVENTS, readonly [before: Act, act: Act]>
> = {
  letters: [
    nothing,
    async (editor) => {
      await letter(editor);
      // The second letter comes when VS Code has told all of the first, as with a person.
      await pause(QUIET_MS);
      await letter(editor);
    },
  ],
  undoToClean: [letter, undo],
  undoPastSave: [
    async (editor) => {
      await letter(editor);
      await save();
    },
    undo,
  ],
  save: [letter, save],
  saveUnchanged: [nothing, save],
  revert: [letter, revert],
  overwrite: [
    nothing,
    async ({ document }) => {
      // VS Code begins to watch a file some time after it opened it, and hears nothing of what was written before.
      const write = async () => {
        fs.writeFileSync(document.fileName, 'three\n');
        await pause(WRITTEN_MS);
        return document.version > 1;
      };
      await readUntil(write, Boolean);
    },
  ],
  languageChanged: [
    letter,
    ({ document }) =>
      vscode.languages.setTextDocumentLanguage(document, 'markdown'),
  ],
  closeChanged: [letter, close],
};

/** Opens a file as a person does. VS Code holds one for a while that an extension opened, and tells late of its end. */
async function opened(file: string): Promise<vscode.TextEditor> {
  await executeCommand('vscode.open', vscode.Uri.file(file));
  const { activeTextEditor: editor } = vscode.window;
  assert.equal(editor?.document.fileName, file);
  return editor!;
}

/** Hears what VS Code tells of one file. */
function listenTo(file: string) {
  const heard: string[] = [];
  const hear = (what: unknown, document: vscode.TextDocument) => {
    if (document.uri.fsPath === file) {
      const state = document.isDirty ? 'dirty' : 'clean';
      const end = document.isClosed ? ' closed' : '';
      heard.push(`${what} v${document.version} ${state}${end}`);
    }
  };
  const { workspace } = vscode;
  const listening = vscode.Disposable.from(
    workspace.onDidChangeTextDocument(({ contentChanges, document }) =>
      hear(contentChanges.length, document),
    ),
    workspace.onDidSaveTextDocument((one) => hear('save', one)),
    workspace.onDidCloseTextDocument((one) => hear('close', one)),
    workspace.onDidOpenTextDocument((one) => hear('open', one)),
  );
  return { heard, dispose: () => listening.dispose() };
}

/**
 * Does each act to a file of its own, and compares what VS Code tells with the record.
 * @param log - Hears which acts could not be done.
 */
export async function checkDocumentEventsWindow(
  log: (line: string) => void,
): Promise<void> {
  const made = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-events-'));
  const folder = pathInWindow(fs.realpathSync(made));
  try {
    const others: string[] = [];
    for (const [name, [before, act]] of Object.entries(ACTS)) {
      if (act === undo && !vscode.window.state.focused) {
        log(`document-events ${name} skipped: the window has no focus`);
        continue;
      }
      const file = path.join(folder, `${name}.txt`);
      fs.writeFileSync(file, 'one\ntwo\n');
      const editor = await opened(file);
      await before(editor);
      await pause(QUIET_MS);
      const { dispose, heard } = listenTo(file);
      await act(editor);
      const told = DOCUMENT_EVENTS[name as keyof typeof DOCUMENT_EVENTS];
      await readUntil(
        () => heard.join(', '),
        (now) => now === told,
      );
      await pause(QUIET_MS);
      dispose();
      if (heard.join(', ') !== told) {
        others.push(`${name}: ${heard.join(', ')} instead of ${told}`);
      }
      await close();
    }
    assert.deepEqual(others, [], 'VS Code tells otherwise than the record');
  } finally {
    await executeCommand('workbench.action.closeAllEditors');
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
