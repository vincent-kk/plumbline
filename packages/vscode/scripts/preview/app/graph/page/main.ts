// The script of the preview's graph, which lib/build/buildPages.mjs bundles for its webview.
import { startGraphPage } from '#vscode/features/graph/view/lib/page/startGraphPage';

const post = startGraphPage();
// A step `told` of the check, which must not take the focus as a command of VS Code would.
window.addEventListener('preview-tell', (event) => {
  if ('detail' in event) {
    post?.({ kind: 'tell', what: event.detail });
  }
});
