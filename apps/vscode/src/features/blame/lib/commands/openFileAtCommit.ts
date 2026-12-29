import * as vscode from 'vscode';
import { cleanText } from '@plumbline/core/tools/safe-text';
import {
  permitFetch,
  REVISION_KIND,
  revisionUri,
  selectOnceRead,
} from '#vscode/tools/revisions';
import { shortId } from '#vscode/tools/commit-facts';
import { lineOrigin } from '@plumbline/core/tools/blame-engine/history';
import type { CommittedTarget } from './resolveCommitted';

/** The VS Code command that opens a document under a title of our own. */
const OPEN_COMMAND = 'vscode.open';

/**
 * Opens the file of a line as its commit left it, read-only and under its path then, with the
 * cursor on the line. The short id in the title tells it from the present file.
 */
export async function openFileAtCommit({
  group,
  line: at,
  record,
}: CommittedTarget): Promise<void> {
  const { path: now, worktree } = record.file;
  const { path, line } = lineOrigin(now, group, at + 1);
  const bytes = Buffer.from(path);
  const name = bytes.toString('utf8');
  const uri = revisionUri(
    {
      kind: REVISION_KIND.file,
      gitDir: worktree.gitDir,
      commit: group.commit,
      path: bytes.toString('hex'),
    },
    name,
  );
  const place = new vscode.Range(line - 1, 0, line - 1, 0);
  permitFetch(uri);
  selectOnceRead(uri, place);
  const id = shortId(group.commit);
  await vscode.commands.executeCommand(
    OPEN_COMMAND,
    uri,
    { selection: place, preview: true },
    `${cleanText(name.slice(name.lastIndexOf('/') + 1))} (${id})`,
  );
}
