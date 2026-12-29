import * as vscode from 'vscode';
import { REVISION_TEXT } from '../../constants/presentation';
import { REVISION_KIND } from '../../constants/revisionKinds';
import type { RevisionSource } from '../../types/revisionSource';
import { createRevisionReader, type Reading } from './createRevisionReader';
import { documentStates } from './documentStates';
import { decodeRevisionQuery } from './revisionQuery';
import { REVISION_SCHEME } from './revisionUri';

/**
 * Registers the read-only revision documents: a commit's header, stat and patch, or a file at a commit. One that cannot
 * be read says why, since an empty one would look like a deleted file. One that VS Code restored before its
 * repository was known is read again once it is. git asks a remote only for one that the user has opened.
 */
export function createRevisionProvider({
  history,
  locator,
}: RevisionSource): vscode.Disposable {
  const read = createRevisionReader(history);
  const changed = new vscode.EventEmitter<vscode.Uri>();
  /** The documents shown before their repository was known, by their address, which is another object each time. */
  const early = new Map<string, { uri: vscode.Uri; gitDir: string }>();
  /** The readings on their way that may fetch, so that one press asks the remote once. */
  const fetching = new Map<string, Promise<Reading>>();
  const readAgain = (uri: vscode.Uri) => {
    if (documentStates.isPressed(uri) && documentStates.isUnread(uri)) {
      changed.fire(uri);
    }
  };
  const provider: vscode.TextDocumentContentProvider = {
    onDidChange: changed.event,
    provideTextDocumentContent: async (uri) => {
      const query = decodeRevisionQuery(uri.query);
      if (query === undefined) {
        return REVISION_TEXT.noQuery;
      }
      if (query.kind === REVISION_KIND.empty) {
        return '';
      }
      const wt = locator.known(query.gitDir);
      if (wt === undefined) {
        early.set(String(uri), { uri, gitDir: query.gitDir });
        return REVISION_TEXT.unknownRepository;
      }
      const key = String(uri);
      const fetch = () => {
        const reading =
          fetching.get(key) ??
          read(query, wt, true).then((found) => {
            fetching.delete(key);
            if (!found.isRead) {
              documentStates.release(uri);
            }
            return found;
          });
        fetching.set(key, reading);
        return reading;
      };
      const local = documentStates.isPressed(uri)
        ? undefined
        : await read(query, wt, false);
      // The user can have opened it while it was read.
      const found =
        local !== undefined && (local.isRead || !documentStates.isPressed(uri))
          ? local
          : await fetch();
      documentStates.setRead(uri, found.isRead);
      return found.text;
    },
  };
  return vscode.Disposable.from(
    changed,
    locator.onKnown((wt) => {
      for (const [key, { uri, gitDir }] of early) {
        if (gitDir === wt.gitDir) {
          early.delete(key);
          changed.fire(uri);
        }
      }
    }),
    // VS Code does not ask again for one that stands open, and hears of no change of one that has its text already but
    // is not open yet.
    documentStates.onPressed(readAgain),
    vscode.workspace.onDidOpenTextDocument(({ uri }) => readAgain(uri)),
    vscode.workspace.onDidCloseTextDocument(({ isClosed, uri }) => {
      // Another language for a document is told as a close too. It is not closed then, and is not read again.
      if (isClosed) {
        documentStates.close(uri);
        early.delete(String(uri));
      }
    }),
    vscode.workspace.registerTextDocumentContentProvider(
      REVISION_SCHEME,
      provider,
    ),
  );
}
