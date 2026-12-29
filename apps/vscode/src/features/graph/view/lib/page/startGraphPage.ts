import type { HostMessage } from '#vscode/features/graph/host';
import { createGraphPage } from './createGraphPage';

/** What VS Code gives a page to speak to the extension with; it can be asked for once. */
declare function acquireVsCodeApi(): {
  postMessage(message: object): void;
  setState(state: object): void;
};

/**
 * Starts the page in the element `#graph` of its shell, and asks the host for everything. VS Code runs the script
 * again when it makes the page anew, so that the host tells all of it once more.
 * @returns What says something to the host; nothing without that element.
 */
export function startGraphPage(): ((message: object) => void) | undefined {
  const page = document.querySelector<HTMLElement>('#graph');
  if (page === null) {
    return undefined;
  }
  const host = acquireVsCodeApi();
  const post = (message: object) => host.postMessage(message);
  const graph = createGraphPage({ page, post });
  window.addEventListener(
    'message',
    ({ data, origin }: MessageEvent<HostMessage>) => {
      // VS Code hands on what the extension says from the page's own address, and nobody else can.
      if (origin === window.origin) {
        if (data.kind === 'opened') {
          // VS Code hands it to the host when it brings the page back.
          host.setState({ repository: data.key });
        }
        graph.take(data);
      }
    },
  );
  // VS Code tells of another theme by the classes of the page's body.
  new MutationObserver(graph.redraw).observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
  post({ kind: 'ready' });
  return post;
}
