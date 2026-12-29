import * as vscode from 'vscode';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { ChangePlace } from '../../types/changePlace';
import { permitFetch } from '../documents/permitFetch';
import { changeSides, type Span } from './changeSides';
import { changesRequest } from './changesRequest';
import { hasText } from './hasText';
import { waitForDrawing } from './waitForDrawing';
import type { ChangedFile } from '../../types/changedFile';

/** VS Code's command for the comparisons of several files in one editor. */
const CHANGES_COMMAND = 'vscode.changes';
/** The one of its own features, which can bring a file into sight. No other one can, and this one may change or go. */
const CHANGES_AT_COMMAND = '_workbench.openMultiDiffEditor';
/** The scheme that VS Code gives to the source of such an editor. */
const SOURCE_SCHEME = 'multi-diff-editor';

/**
 * Opens the changed files side by side in one editor.
 * @param title - The title of the editor.
 * @param place - What comes into sight once VS Code has drawn the files; the first file stays there when it is missing, or not
 *   among those that are there after, or when the user goes elsewhere before.
 * @param name - Becomes the resource of the tab, by which the menus of the manifest know it; one that no tab had before. The
 *   tab has none of ours when it is missing, or when VS Code has only the public command.
 * @returns Whether it was opened, which does not wait for the place; not when no file has a text to compare.
 */
export async function openChanges(
  title: string,
  wt: RepoWorktree,
  span: Span,
  files: readonly ChangedFile[],
  place?: ChangePlace,
  name?: vscode.Uri,
): Promise<boolean> {
  const compared = files.filter(hasText);
  if (compared.length === 0) {
    return false;
  }
  const { executeCommand } = vscode.commands;
  const sides = compared.map((one) => changeSides(wt, span, one));
  const documents = sides
    .flatMap(({ left, right }) => [left, right])
    .filter((one) => one !== undefined);
  // VS Code asks for each of them once the user comes to it.
  permitFetch(...documents);
  const at = compared.findIndex(({ path }) => path === place?.path);
  const document = sides[at]?.right;
  if (document !== undefined || name !== undefined) {
    // A source that was used before would show the files that it had then.
    const source =
      name ??
      vscode.Uri.from({
        ...{ scheme: SOURCE_SCHEME, path: crypto.randomUUID() },
      });
    const isDrawn = waitForDrawing(title, documents);
    try {
      const request = changesRequest(title, source, sides);
      await executeCommand(CHANGES_AT_COMMAND, request);
      if (document === undefined) {
        return true;
      }
      const seen = { document, line: place?.line };
      const reveal = changesRequest(title, source, sides, seen);
      void isDrawn()
        .then((is) => is && executeCommand(CHANGES_AT_COMMAND, reveal))
        // The files are open, from the first one on.
        .catch(() => undefined);
      return true;
    } catch {
      // The public command opens them all the same.
    }
  }
  const rows = sides.map(({ file, left, right }) => [file, left, right]);
  await executeCommand(CHANGES_COMMAND, title, rows);
  return true;
}
