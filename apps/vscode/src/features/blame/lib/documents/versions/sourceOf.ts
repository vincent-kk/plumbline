import type * as vscode from 'vscode';
import { FILE_SCHEME } from '@plumbline/core/tools/repo';
import { shownFile } from '#vscode/tools/revisions';
import { GIT_SCHEME } from '#vscode/features/blame/constants/fileSelector';
import type { DocumentSource } from '#vscode/features/blame/types/documentSource';
import { readGitQuery } from './readGitQuery';

/**
 * Tells from its address what a document shows.
 * @returns Nothing for a document that has no blame, whatever is known of others.
 */
export function sourceOf(uri: vscode.Uri): DocumentSource | undefined {
  if (uri.scheme === FILE_SCHEME) {
    return { shows: 'file' };
  }
  if (uri.scheme === GIT_SCHEME) {
    return readGitQuery(uri.query);
  }
  const shown = shownFile(uri);
  return shown && { shows: 'commit', place: shown, commit: shown.commit };
}
