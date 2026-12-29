import * as vscode from 'vscode';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { permitFetch } from '../documents/permitFetch';
import { changeSides, type Span } from './changeSides';
import { hasText } from './hasText';
import type { ChangedFile } from '../../types/changedFile';

/**
 * Opens a file read-only as the newer commit has it, or as the older one had it when it was deleted, unless
 * it has no text.
 */
export async function openVersion(
  wt: RepoWorktree,
  span: Span,
  file: ChangedFile,
): Promise<void> {
  const { left, right } = changeSides(wt, span, file);
  const uri = right ?? left;
  if (uri !== undefined && hasText(file)) {
    permitFetch(uri);
    const document = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(document, { preview: true });
  }
}
