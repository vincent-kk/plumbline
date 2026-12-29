// The script of the preview's reviewer, which lib/build/buildPages.mjs bundles for the view of the product.
import { startReviewPage } from '#vscode/features/pull-request/view/lib/page/startReviewPage';
import { NOW } from '../../world/cast';

declare function acquireVsCodeApi(): {
  setState(state: object): void;
  postMessage(message: object): void;
};

// VS Code keeps what a page remembered, and gives its functions once; each scene begins without what the last one left.
const host = acquireVsCodeApi();
host.setState({});
// The check reads for which commit a mark of a viewed file was said to be, and of which commit a file was opened.
const { dataset } = document.documentElement;
Object.assign(globalThis, {
  acquireVsCodeApi: () => ({
    ...host,
    postMessage: (message: {
      readonly kind?: string;
      readonly head?: string;
      readonly of?: string;
    }) => {
      if (message.kind === 'tick') {
        dataset.tickedFor = message.head;
      } else if (message.kind === 'open') {
        dataset.openedOf = message.of;
      }
      host.postMessage(message);
    },
  }),
});

// A step `told again` of the check: the last message comes once more, and the page draws all of it anew. With `told another
// head` the files come as those of a commit that was pushed just now, and with `told no commits` the commits have gone.
// With `told the arrival` the branch of the pull request is checked out, as by a git beside VS Code.
let last: unknown;
let files: { readonly head: string } | undefined;
let pull: object | undefined;
let branch: object | undefined;
window.addEventListener('message', ({ data }) => {
  last = data;
  if (data.kind === 'files') {
    files = data;
    dataset.head ??= data.head;
  } else if (data.kind === 'pull') {
    pull = data.pull;
  } else if (data.kind === 'branch') {
    branch = data;
  }
});
window.addEventListener('preview-tell', (event) => {
  const what = 'detail' in event ? event.detail : undefined;
  const data =
    what === 'another head'
      ? { ...files, head: 'f'.repeat(40) }
      : what === 'no commits'
        ? { kind: 'pull', pull: { ...pull, commits: [] } }
        : what === 'the arrival'
          ? { ...branch, button: { act: 'back', to: 'main', on: 'doors' } }
          : last;
  window.dispatchEvent(new MessageEvent('message', { data }));
});
startReviewPage(() => NOW);
