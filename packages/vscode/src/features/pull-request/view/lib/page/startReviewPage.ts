import type { ToHost, ToPage } from '#vscode/features/pull-request/host';
import { createReviewPage, type Kept } from './createReviewPage';

/** What VS Code gives a page to speak to the extension with; it can be asked for once. */
declare function acquireVsCodeApi(): {
  postMessage(message: ToHost): void;
  getState(): Kept | undefined;
  setState(kept: Kept): void;
};

/**
 * Starts the page in the element `#review` of its shell, and asks the host for everything. VS Code runs the script
 * again when it makes the page anew, so that the host tells all of it once more.
 * @param now - Gives the time in Unix seconds.
 */
export function startReviewPage(now: () => number): void {
  const page = document.querySelector<HTMLElement>('#review');
  if (page === null) {
    return;
  }
  const host = acquireVsCodeApi();
  const say = (message: ToHost) => host.postMessage(message);
  const review = createReviewPage({
    ...{ page, say, now },
    memory: {
      get: () => host.getState() ?? {},
      set: (kept) => host.setState(kept),
    },
  });
  // Only the extension can send a message to its page.
  window.addEventListener('message', ({ data }: MessageEvent<ToPage>) =>
    review.take(data),
  );
  say({ kind: 'ready' });
}
