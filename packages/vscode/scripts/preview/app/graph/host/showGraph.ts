import * as vscode from 'vscode';
import { SCREENS } from '#vscode/extension/constants/screens';
import { realRepository, type CollectedGraph } from '../data/realRepository';
import type { GraphCase } from '../graphCase';
import { attachPage } from './attachPage';
import { createGraphHost } from './createGraphHost';

const run = (command: string, ...args: unknown[]) =>
  vscode.commands.executeCommand(command, ...args);
/** Reads the real repository that the build put beside the script. */
async function readReal(folder: vscode.Uri) {
  const file = vscode.Uri.joinPath(folder, 'realGraph.json');
  const bytes = await vscode.workspace.fs.readFile(file);
  const collected: CollectedGraph = JSON.parse(new TextDecoder().decode(bytes));
  return realRepository(collected);
}
/** The graph in a narrow column beside an empty one, and one column again. */
const NARROW = { orientation: 0, groups: [{ size: 0.32 }, { size: 0.68 }] };
const WHOLE = { orientation: 0, groups: [{}] };

/**
 * Shows the graph in a tab.
 * @param webviewFolder - The folder of the icon font, beside which the page's script is.
 * @param nowSeconds - The present of all scenes.
 */
export async function showGraph(
  webviewFolder: vscode.Uri,
  { isNarrow, isReal, repository, ...given }: GraphCase,
  nowSeconds: number,
): Promise<vscode.Disposable> {
  const folder = vscode.Uri.joinPath(webviewFolder, '..');
  const shown = isReal ? await readReal(folder) : repository(nowSeconds);
  const host = createGraphHost(shown, given, nowSeconds);
  if (isNarrow) {
    await run('vscode.setEditorLayout', NARROW);
  }
  const { icon, label } = SCREENS.graph;
  const panel = vscode.window.createWebviewPanel(
    'plumblinePreview.graphTab',
    label,
    vscode.ViewColumn.One,
  );
  panel.iconPath = new vscode.ThemeIcon(icon);
  attachPage(panel.webview, folder, host);
  return new vscode.Disposable(() => {
    panel.dispose();
    if (isNarrow) {
      void run('vscode.setEditorLayout', WHOLE);
    }
  });
}
