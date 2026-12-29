import * as vscode from 'vscode';
import { OBJECT_ID } from '@plumbline/core/tools/git';
import type { VersionSource } from '#vscode/features/blame/types/documentSource';

/** What VS Code's git extension writes for the text of the index; the second one is `HEAD` for a file that is not staged. */
const OF_INDEX: readonly unknown[] = ['', '~'];
const HEAD = 'HEAD';

const parsed = (query: string): unknown => {
  try {
    return JSON.parse(query);
  } catch {
    return undefined;
  }
};

/**
 * Reads the query of an address of VS Code's git extension, `{ path, ref }` as JSON. Nobody promises that form, so it is read
 * as a text of a stranger.
 * @returns Nothing for what does not fit, and for a side of a conflict or a submodule.
 */
export function readGitQuery(query: string): VersionSource | undefined {
  const value = parsed(query);
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const { path, ref } = value as { path?: unknown; ref?: unknown };
  if (typeof path !== 'string' || path === '' || path.includes('\0')) {
    return undefined;
  }
  const place = { fsPath: vscode.Uri.file(path).fsPath };
  if (OF_INDEX.includes(ref)) {
    return { shows: 'index', place };
  }
  if (ref === HEAD) {
    return { shows: 'commit', place };
  }
  return typeof ref === 'string' && OBJECT_ID.test(ref)
    ? { shows: 'commit', place, commit: ref }
    : undefined;
}
