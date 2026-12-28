import type { Webview } from 'vscode';
import type { Html } from '../../types/html';

/**
 * Gives a page its HTML, in place of what it had. This is the only place that does, so that no plain
 * text gets there.
 */
export function writePage(webview: Webview, page: Html): void {
  webview.html = page;
}
