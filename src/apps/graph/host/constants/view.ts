/** VS Code's name of the tab, by which it brings one back when a window is opened again. */
export const GRAPH_VIEW_TYPE = 'plumbline.graph';

/** How long the status bar says what went well. */
export const DONE_SHOWN_MS = 8_000;

/** The texts that VS Code itself shows; every other sentence belongs to the page. */
export const VIEW_TEXT = {
  title: 'Branch Graph',
  terminal: 'Plumbline',
  /** Beside a note that has no room for all that git said. */
  output: 'Show Output',
  /** In place of what a button of an old note would do. */
  closed: 'The graph that this was about is closed. Nothing was done',
} as const;
