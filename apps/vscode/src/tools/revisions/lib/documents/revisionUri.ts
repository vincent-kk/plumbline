import * as vscode from 'vscode';
import { REVISION_KIND } from '../../constants/revisionKinds';
import { encodeRevisionQuery, type RevisionQuery } from './revisionQuery';
import { shortName } from './shortName';

/** The scheme of the read-only documents. */
export const REVISION_SCHEME = 'plumbline-revision';

/**
 * The URI of a revision document: its path names what it shows, so VS Code picks the
 * language from the file name, and its query is the revision query.
 * @param name - A git path, whose part after the last `/` ends the URI path, or a label.
 */
export function revisionUri(query: RevisionQuery, name: string): vscode.Uri {
  const commit =
    query.kind === REVISION_KIND.empty
      ? REVISION_KIND.empty
      : shortName(query.commit);
  return vscode.Uri.from({
    scheme: REVISION_SCHEME,
    path: `/${commit}/${name.slice(name.lastIndexOf('/') + 1)}`,
    query: encodeRevisionQuery(query),
  });
}
