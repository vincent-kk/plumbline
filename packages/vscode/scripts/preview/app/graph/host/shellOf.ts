import * as vscode from 'vscode';
import { GRAPH_STYLE } from '#vscode/features/graph/view/constants/graphStyle';
import { ICON_FONTS, OWN_ICONS_STYLE } from '#vscode/tools/page-kit';

const TITLE = 'Graph';

/** The shell of the page; everything in it is made by its script. */
export const shellOf = (webview: vscode.Webview, folder: vscode.Uri) => {
  const nonce = crypto.randomUUID();
  const address = (name: string) =>
    webview.asWebviewUri(vscode.Uri.joinPath(folder, name)).toString();
  const policy = `default-src 'none'; img-src data:; font-src ${webview.cspSource}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<title>${TITLE}</title>
<style nonce="${nonce}">@font-face { font-family: codicon; src: url("${address(`webview/${ICON_FONTS.usual}`)}") format("truetype"); }
@font-face { font-family: codicon; src: url("${address(`webview/${ICON_FONTS.own}`)}") format("truetype"); ${OWN_ICONS_STYLE} }
${GRAPH_STYLE}</style>
</head>
<body>
<main id="graph"></main>
<script nonce="${nonce}" src="${address('graphPage.js')}"></script>
</body>
</html>`;
};
