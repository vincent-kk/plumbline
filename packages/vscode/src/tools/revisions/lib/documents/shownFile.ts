import type * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import { REVISION_KIND } from '../../constants/revisionKinds';
import { documentStates } from './documentStates';
import { decodeRevisionQuery } from './revisionQuery';
import { REVISION_SCHEME } from './revisionUri';

/** A file at a commit. */
export interface ShownFile {
  /** The git folder of its worktree. */
  readonly gitDir: string;
  readonly commit: Sha;
  /** The path from the worktree top level, as the tree's bytes. */
  readonly path: Uint8Array;
}

/**
 * Tells which file a document of this module shows.
 * @param uri - The address of any document.
 * @returns Nothing for the patch of a commit, an empty side, an address that is not from here, and a document that only says why
 *   its file could not be read.
 */
export function shownFile(uri: vscode.Uri): ShownFile | undefined {
  if (uri.scheme !== REVISION_SCHEME || documentStates.isUnread(uri)) {
    return undefined;
  }
  const query = decodeRevisionQuery(uri.query);
  if (query?.kind !== REVISION_KIND.file) {
    return undefined;
  }
  const { commit, gitDir, path } = query;
  return { commit, gitDir, path: Uint8Array.from(Buffer.from(path, 'hex')) };
}
