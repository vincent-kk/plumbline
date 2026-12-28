import * as vscode from 'vscode';
import type { CommitColumn } from '../commitColumn/createCommitColumn';
import type { FileBlameLens } from '../fileBlame/createFileBlameLens';
import type { createLineEndLens } from '../lineEnd/createLineEndLens';
import type { PullWatch } from '../pulls/createPullWatch';
import type { createStatusItem } from '../status/createStatusItem';

/** Everything that shows something of a document. */
interface Drawn {
  readonly column: Pick<CommitColumn, 'render'>;
  readonly fileBlame: Pick<FileBlameLens, 'render'>;
  readonly lineEnd: Pick<ReturnType<typeof createLineEndLens>, 'render'>;
  /** It shows nothing itself, but tells the lookup what is shown. */
  readonly pulls: Pick<PullWatch, 'update'>;
  readonly status: Pick<ReturnType<typeof createStatusItem>, 'show'>;
  /** Tells those that show something of a document beside the blame. */
  readonly onDocument: (uri: string) => void;
}

/** What is drawn again after what, in one place: a lens that is added is added to each of these. */
export interface Drawing {
  /** After other editors came into sight. */
  editors(shown: readonly vscode.TextEditor[]): void;
  /** After what is known of a document changed. */
  document(changed: vscode.TextDocument): void;
  /** After whole-file blame was turned on or off, which draws its bands itself. */
  fileBlame(): void;
  /** After a setting changed. */
  all(): void;
}

/** Creates it. */
export function createDrawing({
  column,
  fileBlame,
  lineEnd,
  onDocument,
  pulls,
  status,
}: Drawn): Drawing {
  const render = (editors: readonly vscode.TextEditor[]) => {
    for (const editor of editors) {
      void lineEnd.render(editor);
      void fileBlame.render(editor);
      void column.render(editor);
    }
  };
  const tell = () => {
    status.show();
    pulls.update();
  };
  const visible = () => vscode.window.visibleTextEditors;
  return {
    editors: (shown) => {
      render(shown);
      // The file that the item tells of may be closed.
      tell();
    },
    document: (changed) => {
      render(visible().filter(({ document }) => document === changed));
      tell();
      onDocument(changed.uri.toString());
    },
    fileBlame: () => {
      for (const editor of visible()) {
        void lineEnd.render(editor);
        void column.render(editor);
      }
      tell();
    },
    all: () => {
      tell();
      render(visible());
    },
  };
}
