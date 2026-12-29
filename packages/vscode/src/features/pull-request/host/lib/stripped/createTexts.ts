import * as vscode from 'vscode';
import { REVIEW_TEXT } from '../../constants/presentation';

/** The scheme of the documents without comments. */
const SCHEME = 'plumbline-without-comments';

/** Documents of texts that are in memory only. */
export interface Texts extends vscode.Disposable {
  /**
   * Makes a document that nobody can edit; its text is forgotten when it is closed.
   * @param path - A git path, by whose ending VS Code knows the language.
   */
  add(path: string, text: string): vscode.Uri;
  /** Forgets the text of a document that was never opened. */
  remove(uri: vscode.Uri): void;
}

/** Registers the documents. One that VS Code restored after a restart says that its text is gone. */
export function createTexts(): Texts {
  const texts = new Map<string, string>();
  const listening = vscode.Disposable.from(
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, {
      provideTextDocumentContent: (uri) =>
        texts.get(String(uri)) ?? REVIEW_TEXT.stripped.gone,
    }),
    vscode.workspace.onDidCloseTextDocument(({ uri }) =>
      texts.delete(String(uri)),
    ),
  );
  return {
    add: (path, text) => {
      // Never the address of a restored document, which would keep saying that its text is gone.
      const query = globalThis.crypto.randomUUID();
      const uri = vscode.Uri.from({ scheme: SCHEME, path: `/${path}`, query });
      texts.set(String(uri), text);
      return uri;
    },
    remove: (uri) => void texts.delete(String(uri)),
    dispose: () => listening.dispose(),
  };
}
