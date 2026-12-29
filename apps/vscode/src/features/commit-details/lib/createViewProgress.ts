import * as vscode from 'vscode';

/** The progress bar of a view. */
export interface ViewProgress {
  /** Shows it; it goes on when it is shown already. */
  show(): void;
  stop(): void;
}

/**
 * Creates the progress bar of a view, which says without words that it waits.
 * @param viewId - The view's id in the manifest.
 */
export function createViewProgress(viewId: string): ViewProgress {
  let stop: (() => void) | undefined;
  const start = () =>
    void vscode.window.withProgress(
      { location: { viewId } },
      () => new Promise<void>((done) => (stop = done)),
    );
  return {
    show: () => stop ?? start(),
    stop: () => {
      stop?.();
      stop = undefined;
    },
  };
}
