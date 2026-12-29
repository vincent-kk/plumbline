import type { HostMessage, PageMessage } from '#vscode/features/graph/host';
import { showNote } from '#vscode/features/graph/host/lib/view/showNote';
import * as vscode from 'vscode';
import { tellNotHere } from '../../tellNotHere';
import type { GraphHost } from './createGraphHost';
import { shellOf } from './shellOf';
import { toldOf } from './toldOf';

/** The check has the host tell something by itself; the product has no such message. */
interface Tell {
  readonly kind: 'tell';
  readonly what: string;
}

/**
 * Puts the page of the graph into a webview and answers it.
 * @param folder - The `dist` of the preview, with the page's script and the icon font.
 */
export function attachPage(
  webview: vscode.Webview,
  folder: vscode.Uri,
  host: GraphHost,
): void {
  webview.options = { enableScripts: true, localResourceRoots: [folder] };
  const send = (messages: readonly object[]) =>
    messages.forEach((one) => void webview.postMessage(one));
  webview.onDidReceiveMessage((message: PageMessage | Tell) => {
    if (message.kind === 'tell') {
      send(host.tell(message.what));
      return;
    }
    if (message.kind === 'notify') {
      void showNote(message, {
        write: () => undefined,
        show: () => tellNotHere('shows in its log what git said'),
      }).then((act) =>
        send(act ? [{ kind: 'note-act', act } satisfies HostMessage] : []),
      );
    }
    const told = toldOf(message);
    if (told !== undefined) {
      tellNotHere(told);
    }
    send(host.answer(message));
  });
  webview.html = shellOf(webview, folder);
}
