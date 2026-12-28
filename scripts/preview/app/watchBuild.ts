import * as vscode from 'vscode';
import PREVIEW from './commands.json';

const LOOK_MS = 1000;

/** Reads the id that `lib/build/writeBuildMark.mjs` left; undefined where there is none. */
const readMark = async (mark: string) => {
  try {
    // The time keeps the browser from answering with what it stored.
    const response = await fetch(`${mark}?${Date.now()}`);
    return response.ok ? await response.text() : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Tells of a new build. While the page is looked at, a button of the status bar offers to
 * reload, since a reload closes the hover that is being judged; otherwise the page reloads by
 * itself. The scene that was shown comes back either way.
 *
 * @param extension - The address the extension was loaded from. Without the id of a build there,
 *   as in `preview:check`, nothing is watched.
 */
export async function watchBuild(
  extension: vscode.Uri,
): Promise<vscode.Disposable> {
  const mark = vscode.Uri.joinPath(extension, 'dist/build.json').toString();
  const reload = () =>
    vscode.commands.executeCommand('workbench.action.reloadWindow');
  const command = vscode.commands.registerCommand(PREVIEW.reload, reload);
  const opened = await readMark(mark);
  if (opened === undefined) {
    return command;
  }
  let isOld = false;
  const button = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
    Number.MAX_SAFE_INTEGER,
  );
  button.text = '$(refresh) New build. Reload';
  button.command = PREVIEW.reload;
  button.backgroundColor = new vscode.ThemeColor(
    'statusBarItem.warningBackground',
  );
  const offer = () =>
    vscode.window.state.focused ? button.show() : void reload();
  const timer = setInterval(async () => {
    const present = isOld ? undefined : await readMark(mark);
    if (present !== undefined && present !== opened && !isOld) {
      isOld = true;
      offer();
    }
  }, LOOK_MS);
  return vscode.Disposable.from(
    command,
    button,
    vscode.window.onDidChangeWindowState(() => isOld && offer()),
    { dispose: () => clearInterval(timer) },
  );
}
