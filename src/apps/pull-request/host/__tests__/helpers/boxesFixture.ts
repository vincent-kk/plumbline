import { vi } from 'vitest';
import * as vscode from 'vscode';

/** Stands in for VS Code's boxes of comments, of which it tells those that are shown now. */
export function boxesFixture() {
  const shown = new Set<vscode.CommentThread>();
  const controller = {
    ...{ options: undefined, dispose: () => undefined },
    commentingRangeProvider: undefined as
      vscode.CommentingRangeProvider | undefined,
    createCommentThread: (
      uri: vscode.Uri,
      range: vscode.Range,
      comments: readonly vscode.Comment[],
    ) => {
      const box = {
        ...{ uri, range, comments },
        dispose: () => shown.delete(box),
      } as unknown as vscode.CommentThread;
      shown.add(box);
      return box;
    },
  };
  vi.spyOn(vscode.comments, 'createCommentController').mockReturnValue(
    controller as unknown as vscode.CommentController,
  );
  return {
    /** Each box by its document, its first and last line, its title and its first text. */
    boxes: () =>
      [...shown].map(({ comments: [one], label = '', range, uri }) => ({
        side: String(uri),
        start: range?.start.line ?? -1,
        end: range?.end.line ?? -1,
        ...{ label, text: String(one?.body) },
      })),
    /** The first and last line of each range that takes a comment. */
    rangesOf: async (address: string, lineCount: number) => {
      const uri = vscode.Uri.parse(address, true);
      const ranges =
        await controller.commentingRangeProvider?.provideCommentingRanges(
          { uri, lineCount } as vscode.TextDocument,
          {} as vscode.CancellationToken,
        );
      return (ranges as vscode.Range[]).map(
        ({ end, start }) => [start.line, end.line] as const,
      );
    },
    /** A box that the user opened at these lines. */
    boxAt: (address: string, start: number, end: number) =>
      ({
        uri: vscode.Uri.parse(address, true),
        range: new vscode.Range(start, 0, end, 0),
        dispose: () => undefined,
      }) as unknown as vscode.CommentThread,
  };
}
