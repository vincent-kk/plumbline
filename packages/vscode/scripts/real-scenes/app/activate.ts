// The entry of the extension that draws the collected lines in VS Code for the Web, which loads it
// by the `browser` field of the manifest lib/buildScenes.mjs makes. It is not part of the product.
import * as vscode from 'vscode';
import { createLenses } from '#vscode/extension/lib/lenses/createLenses';
import IDS from '../../preview/app/commands.json';
import { fromJson } from '../lib/json';
import type { RealCase, RealCases } from '../types/realCase';
import { replay } from './replay';

/** The longest wait for the lenses to draw. */
const DRAW_MS = 5000;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Reads the collected lines and registers the command that shows the next one. */
export async function activate(
  context: vscode.ExtensionContext,
): Promise<void> {
  const { extensionUri } = context;
  const file = vscode.Uri.joinPath(extensionUri, 'cases.json');
  const webviewFolder = vscode.Uri.joinPath(extensionUri, 'dist/webview');
  const bytes = await vscode.workspace.fs.readFile(file);
  const { now, cases } = fromJson(new TextDecoder().decode(bytes)) as RealCases;
  const [folder] = vscode.workspace.workspaceFolders ?? [];
  let lenses: ReturnType<typeof createLenses> | undefined;
  let at = -1;
  const drawn = async () => {
    const end = Date.now() + DRAW_MS;
    const isDrawn = () =>
      lenses
        ?.snapshot()
        .documents.some(({ lineEndText }) => lineEndText !== undefined);
    while (!isDrawn() && Date.now() < end) {
      await pause(50);
    }
  };
  const showHover = () =>
    void vscode.commands.executeCommand('editor.action.showHover', {
      focus: 'noAutoFocus',
    });
  const show = async (real: RealCase) => {
    lenses?.dispose();
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    if (folder === undefined) {
      throw new Error('the scenes were opened without their folder');
    }
    const uri = vscode.Uri.joinPath(folder.uri, String(at), real.path);
    const document = await vscode.workspace.openTextDocument(uri);
    const { end } = document.lineAt(real.line - 1).range;
    await vscode.window.showTextDocument(document, {
      preview: false,
      selection: new vscode.Range(end, end),
    });
    lenses = createLenses(replay(real, now, webviewFolder));
    await drawn();
    showHover();
    // check.mjs waits for this line.
    console.log(`PREVIEW_SCENE ${at} SHOWN`);
  };
  const { commands } = context.extension.packageJSON.contributes as {
    commands: { command: string }[];
  };
  context.subscriptions.push(
    ...commands.map(({ command }) =>
      vscode.commands.registerCommand(command, async () => {
        const next = cases[at + 1];
        if (command === IDS.next && next !== undefined) {
          at += 1;
          await show(next);
        }
        // There is no way back; the key of the previous scene opens the hover again.
        if (command === IDS.previous) {
          showHover();
        }
      }),
    ),
    { dispose: () => lenses?.dispose() },
  );
  console.log('PREVIEW_SCENE ready SHOWN');
}
