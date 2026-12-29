// Shared helpers of the real-window checks, which run inside the extension host and
// read the lens state through the command the extension registers in test mode only.
import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';
import type { ToPage } from '#vscode/features/pull-request/host';

/** The command `activate` registers in test mode. */
const SNAPSHOT = 'plumbline.test.snapshot';

export interface Snapshot {
  readonly gitRuns: number;
  readonly ghStarts: number;
  readonly watchChanges: number;
  readonly sideBar: {
    readonly commitDetails: {
      readonly kind: string;
      readonly author?: string;
      readonly title?: ReadonlyArray<{ readonly text: string }>;
      readonly files?: { readonly byKind?: Readonly<Record<string, number>> };
      readonly pulls?: ReadonlyArray<{ readonly number: number }>;
    };
    readonly changedFiles: {
      readonly kind: string;
      readonly subject?: { readonly commit: string };
      readonly listed?: {
        readonly files: ReadonlyArray<{ readonly path: string }>;
      };
    };
  } & Readonly<
    Record<
      'lineHistory' | 'fileHistory',
      ReadonlyArray<{ readonly text: string; readonly detail?: string }>
    >
  >;
  /** What the page of the reviewer was told last, by the kind of message. */
  readonly review: {
    readonly [K in ToPage['kind']]?: Extract<ToPage, { kind: K }>;
  };
  readonly rechecks: readonly string[];
  readonly scheduler: { running: number; waiting: number; piledUp: number };
  readonly documents: ReadonlyArray<{
    uri: string;
    source?: string;
    head?: string;
    lineEndText?: string;
    lineEnd?: number;
    decorations: number;
    firstTextMs?: number;
    status?: string;
    statusIcon?: string;
    note?: string;
    lineCommits?: string;
    arrivedLines?: number;
    codeLens?: {
      firstProvideMs: number;
      firstResolveMs?: number;
      resolvedLines: readonly number[];
    };
    fileBlame?: { bands: number[] };
    commitColumn?: { lines: Array<[number, number]>; commits: number };
  }>;
}

export const snapshot = async (): Promise<Snapshot> => {
  const read = await vscode.commands.executeCommand<Snapshot | undefined>(
    SNAPSHOT,
  );
  assert.ok(read !== undefined, 'no lens snapshot');
  return read;
};
export const pause = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** How long a check waits. One Windows of GitHub can be twice as slow as another one, and took 16 s to show 1,000 files. */
export const WAIT_MS = 120_000;

/** Reads again and again until it is right or `WAIT_MS` are over, and gives what was read last. */
export async function readUntil<T>(
  read: () => T | PromiseLike<T>,
  isRight: (found: T) => boolean,
): Promise<T> {
  const end = Date.now() + WAIT_MS;
  let found = await read();
  while (!isRight(found) && Date.now() < end) {
    await pause(25);
    found = await read();
  }
  return found;
}

/** Polls the snapshot until `check` holds, failing after `ms`. */
export async function until<T>(
  label: string,
  check: (s: Snapshot) => T | undefined,
  ms = WAIT_MS,
): Promise<T> {
  const start = Date.now();
  let last: Snapshot | undefined;
  while (Date.now() - start < ms) {
    last = await snapshot();
    const found = check(last);
    if (found !== undefined && found !== false) {
      return found;
    }
    await pause(25);
  }
  // The documents of a check come last, so the newest ones go first into the cut message.
  const newestFirst = last && {
    ...last,
    documents: [...last.documents].reverse(),
  };
  const state = JSON.stringify(newestFirst, (key, value: unknown) =>
    key === 'lineCommits' || key === 'rechecks' ? undefined : value,
  );
  throw new Error(
    `timed out waiting for ${label}; last state ${state.slice(0, 4000)}`,
  );
}
/** Gives a path as VS Code tells it of a document: on Windows it writes the letter of a drive small. */
export const pathInWindow = (file: string) => vscode.Uri.file(file).fsPath;
export const documentOf = (s: Snapshot, file: string) =>
  s.documents.find((d) => d.uri === vscode.Uri.file(file).toString());

/** The line end text of a file; undefined until its blame reached the cursor line. */
export const blamedText = (s: Snapshot, file: string) =>
  documentOf(s, file)?.lineEndText;

/** Opens a file with the cursor on `line` (0-based) and returns its editor. */
export async function open(
  file: string,
  line: number,
): Promise<vscode.TextEditor> {
  const editor = await vscode.window.showTextDocument(vscode.Uri.file(file), {
    preview: false,
  });
  editor.selection = new vscode.Selection(line, 0, line, 0);
  return editor;
}
/** Waits until the active tab has a title that begins with a text. */
export async function tabShown(title: string): Promise<void> {
  const label = () => vscode.window.tabGroups.activeTabGroup.activeTab?.label;
  const shown = await readUntil(
    label,
    (now) => now?.startsWith(title) === true,
  );
  assert.ok(shown?.startsWith(title), `the tab is ${shown}, not ${title}`);
}

/**
 * Waits until a file of a comparison is drawn in the active tab, as the commit has it. A tab with the right title can hold an
 * error of VS Code instead.
 * @param name - The end of the path of the file.
 * @param line - The line that has to be in sight, from 1.
 */
export async function revisionDrawn(
  step: string,
  name: string,
  line: number,
): Promise<void> {
  const editors = () =>
    vscode.window.visibleTextEditors.filter(
      ({ document }) => document.uri.scheme === 'plumbline-revision',
    );
  const isDrawn = () =>
    editors().some(
      ({ document, visibleRanges }) =>
        document.uri.path.endsWith(`/${name}`) &&
        visibleRanges.some(
          ({ end, start }) => start.line < line && line <= end.line + 1,
        ),
    );
  await readUntil(isDrawn, Boolean);
  const seen = editors().map(
    ({ document, visibleRanges }) =>
      `${document.uri.path} ${visibleRanges.map((one) => `${one.start.line + 1}-${one.end.line + 1}`).join()}`,
  );
  assert.ok(
    isDrawn(),
    `${step}: line ${line} of ${name} is not in sight; drawn are ${seen.join('; ') || 'none'}`,
  );
}

/** The text of every hover at a position of a document, with the signs written as entities. */
export const hoverAt = async (
  uri: vscode.Uri,
  line: number,
  character: number,
) => {
  const hovers =
    (await vscode.commands.executeCommand<vscode.Hover[]>(
      'vscode.executeHoverProvider',
      uri,
      new vscode.Position(line, character),
    )) ?? [];
  return hovers
    .flatMap((h) =>
      h.contents.map((c) =>
        typeof c === 'string' ? c : 'value' in c ? c.value : '',
      ),
    )
    .join('\n')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
};
export const hoverText = (file: string, line: number, character: number) =>
  hoverAt(vscode.Uri.file(file), line, character);
export const numbered = (count: number, edits: Record<number, string> = {}) =>
  Array.from(
    { length: count },
    (_, i) => edits[i + 1] ?? `line ${i + 1} original`,
  ).join('\n') + '\n';
