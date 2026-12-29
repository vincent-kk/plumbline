// Window checks of whole-file blame (cards len-13, len-19): off until toggled; age bands
// over the whole file; the hover on every line only while on; the column of commits at the visible lines and
// around them, also while the text is edited, but not where lines wrap; on in the next file too, but not in a
// comparison; off everywhere on a second toggle there.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  documentOf,
  hoverText,
  numbered,
  open,
  type Snapshot,
  until,
} from './windowHelpers';

/** Whether the column stands at every line in sight, with 50 lines to spare each way and never more than 100 beyond. */
function isAround(
  editor: vscode.TextEditor,
  spans: ReadonlyArray<readonly [number, number]> = [],
): boolean {
  const last = editor.document.lineCount - 1;
  const shown = editor.visibleRanges.map(({ end, start }) => [
    ...[start.line, end.line],
  ]) as Array<[number, number]>;
  const lines = spans.reduce((sum, [start, end]) => sum + end - start + 1, 0);
  const inSight = shown.reduce((sum, [start, end]) => sum + end - start + 1, 0);
  return (
    lines <= inSight + 200 * shown.length &&
    shown.every(([start, end]) =>
      spans.some(
        ([from, to]) =>
          from <= Math.max(0, start - 50) && to >= Math.min(last, end + 50),
      ),
    )
  );
}

/** Checks the default, both styles, the hover on every line and where the column of commits is. */
export async function checkFileBlameWindow(): Promise<void> {
  const repository = TestRepository.create();
  const settings = vscode.workspace.getConfiguration('plumbline');
  try {
    const now = Math.floor(Date.now() / 1000);
    const daysAgo = (days: number) => `@${now - days * 86_400} +0000`;
    const changed = { 500: 'line 500 changed', 501: 'line 501 changed' };
    repository.write('w.txt', numbered(1000));
    repository.write('next.txt', numbered(3));
    repository.commit('Seed the file', { GIT_AUTHOR_DATE: daysAgo(400) });
    repository.write('w.txt', numbered(1000, changed));
    repository.commit('Change the middle', { GIT_AUTHOR_DATE: daysAgo(2) });
    repository.write(
      'w.txt',
      numbered(1000, { ...changed, 1000: 'line 1000 edited' }),
    );
    const file = path.join(repository.root, 'w.txt');
    const uri = vscode.Uri.file(file).toString();
    const editor = await open(file, 0);
    const lineEnd = (line: number) => editor.document.lineAt(line).text.length;
    const off = await until('the line end of line 1', (s) =>
      documentOf(s, file)?.lineEndText?.endsWith('· Seed the file')
        ? documentOf(s, file)
        : undefined,
    );
    assert.equal(
      off?.fileBlame,
      undefined,
      'whole-file blame is on by default',
    );
    assert.match(await hoverText(file, 0, lineEnd(0)), /Seed the file/);
    assert.equal(
      await hoverText(file, 300, lineEnd(300)),
      '',
      'a line other than the cursor line hovers while whole-file blame is off',
    );

    await vscode.commands.executeCommand('plumbline.fileBlame.toggle', {
      uri,
      line: 0,
    });
    // Two days old: lines 500-501; 400 days: 1-499 and 502-999; uncommitted: 1000.
    await until(
      'the age bands',
      (s) =>
        JSON.stringify(documentOf(s, file)?.fileBlame?.bands) ===
          '[1,0,0,0,2,1]' && documentOf(s, file)?.commitColumn === undefined,
    );
    assert.match(
      await hoverText(file, 300, lineEnd(300)),
      /Seed the file/,
      'line 301 does not hover while whole-file blame is on',
    );

    await settings.update(
      'fileBlame.style',
      'bandsAndCommits',
      vscode.ConfigurationTarget.Global,
    );
    editor.revealRange(
      new vscode.Range(500, 0, 500, 0),
      vscode.TextEditorRevealType.InCenter,
    );
    // Of the lines in sight and around them, 500 and 502 begin what another commit wrote.
    const isBeside = (commits: number) => (s: Snapshot) => {
      const { commitColumn, decorations } = documentOf(s, file) ?? {};
      return (
        commitColumn?.commits === commits &&
        isAround(editor, commitColumn.lines) &&
        decorations === 0
      );
    };
    await until('the column of commits', isBeside(2));
    assert.match(
      await hoverText(file, 300, 0),
      /Seed the file/,
      'the column of line 301 does not hover',
    );
    assert.equal(await hoverText(file, 300, 2), '', 'the code hovers');
    await editor.edit((edit) =>
      edit.insert(new vscode.Position(500, 0), 'x\n'),
    );
    // The new line parts the two that one commit wrote.
    await until('the column after a new line', isBeside(4));

    const wrapping = vscode.workspace.getConfiguration('editor');
    await wrapping.update('wordWrap', 'on', vscode.ConfigurationTarget.Global);
    await until('no column where lines wrap', (s) => {
      const { commitColumn, lineEndText } = documentOf(s, file) ?? {};
      return commitColumn === undefined && lineEndText !== undefined;
    });
    await wrapping.update(
      ...(['wordWrap', undefined, vscode.ConfigurationTarget.Global] as const),
    );
    await until('the column again', isBeside(4));
    await vscode.commands.executeCommand('workbench.action.files.revert');
    // VS Code tells of it a moment after the command.
    await until('the saved text again', () => !editor.document.isDirty);

    const next = path.join(repository.root, 'next.txt');
    await open(next, 0);
    await until(
      'whole-file blame in the next file',
      (s) =>
        JSON.stringify(documentOf(s, next)?.fileBlame?.bands) ===
        '[0,0,0,0,1,0]',
    );
    await vscode.commands.executeCommand(
      'vscode.diff',
      vscode.Uri.file(next),
      vscode.Uri.file(file),
    );
    await until(
      'a comparison without whole-file blame',
      (s) => documentOf(s, file)?.fileBlame === undefined,
    );
    await open(file, 0);
    await until(
      'whole-file blame in the file that is shown again',
      (s) => documentOf(s, file)?.fileBlame !== undefined,
    );
    await open(next, 0);
    await vscode.commands.executeCommand('plumbline.fileBlame.toggle', {
      uri: vscode.Uri.file(next).toString(),
      line: 0,
    });
    await open(file, 0);
    await until('whole-file blame off everywhere', (s) =>
      [file, next].every((one) => documentOf(s, one)?.fileBlame === undefined),
    );
  } finally {
    await vscode.workspace
      .getConfiguration('editor')
      .update('wordWrap', undefined, vscode.ConfigurationTarget.Global);
    await settings.update(
      'fileBlame.style',
      undefined,
      vscode.ConfigurationTarget.Global,
    );
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
