import * as fs from 'node:fs';
import * as path from 'node:path';
import { bundleMeasured } from './bundleMeasured.mjs';

/** The page of the graph in a checkout. */
export const GRAPH_PAGE = 'src/features/graph/view/lib/page/createGraphPage.ts';

const STYLE = 'src/features/graph/view/constants/graphStyle.ts';
const FONTS = [
  'node_modules/@vscode/codicons/dist/codicon.ttf',
  'scripts/icon/font/plumbline-icons.ttf',
].map((font) => path.join(import.meta.dirname, '../../../..', font));
/** The colors that the page reads or that cover much of it; the measured time does not depend on their values. */
const THEME = {
  'editor-background': '#121314',
  'editorWidget-background': '#202122',
  foreground: '#bfbfbf',
  descriptionForeground: '#8c8c8c',
  'charts-blue': '#57a3f8',
  'charts-green': '#86cf86',
  'charts-orange': '#d18616',
  'charts-purple': '#ad80d7',
  'charts-red': '#ef8773',
  'charts-yellow': '#e0b97f',
  'font-size': '13px',
  'font-family': 'sans-serif',
  'list-inactiveSelectionBackground': '#2c2d2e',
};

/** Gives the HTML that the page of a checkout is drawn in, with its style and the fonts of the icons. */
export async function graphPageShell(source) {
  const code = await bundleMeasured(source, path.join(source, STYLE), {
    format: 'esm',
  });
  const { GRAPH_STYLE } = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  );
  const [usual, own] = FONTS.map((font) =>
    fs.readFileSync(font).toString('base64'),
  );
  const theme = Object.entries(THEME).map(
    ([name, value]) => `--vscode-${name}: ${value};`,
  );
  return `<!DOCTYPE html><html lang="en"><head><style>:root { ${theme.join(' ')} }
@font-face { font-family: codicon; src: url("data:font/ttf;base64,${usual}"); }
@font-face { font-family: codicon; src: url("data:font/ttf;base64,${own}"); unicode-range: U+E000-E0FF; }
html { height: 100%; }${GRAPH_STYLE}</style></head>
<body class="vscode-dark"><main id="graph"></main></body></html>`;
}
