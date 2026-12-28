// Measures how a real repository opens in the graph in a real window. The page draws nothing, so what drawing takes is
// not in the times; `pnpm run measure:graph-page --repository` tells of that.
import * as vscode from 'vscode';
import { ROW_HEIGHT } from '@apps/graph/view/constants/sizes';
import { drawingBytes } from './drawingBytes';
import { openGraph, until, type Message } from './graphCheck/openGraph';
import { open, pause } from './windowHelpers';

/** The rows of a screen. */
const ROWS = 40;
/** The numbers of pull requests come one after the other, and nothing tells of the last one. */
const PULLS_MS = 4_000;
/** The places that are gone to, as parts of the graph. */
const PLACES = [0.5, 0.9, 0.2];
/** In pixels per second: a hand that turns a wheel, and one that swipes on. */
const SPEEDS = [3_000, 12_000];
const SCROLL_MS = 5_000;
/** The time between two frames of a page. */
const FRAME_MS = 16;

type Page = Awaited<ReturnType<typeof openGraph>>;

/** Rows that follow each other, with their texts. */
interface Run {
  readonly first: number;
  readonly texts: readonly unknown[];
}

/** Notes when each row got its title. Call it at once, since a title that came before is not known. */
function titleTimes(page: Page): ReadonlyMap<number, number> {
  const times = new Map<number, number>();
  page.panel.webview.onDidReceiveMessage((value: Message) => {
    if (value.kind !== 'check:heard') {
      return;
    }
    const message = value.message as Message;
    const runs =
      message.kind === 'texts'
        ? [message as unknown as Run]
        : message.kind === 'rows'
          ? ((message.texts ?? []) as readonly Run[])
          : [];
    const now = performance.now();
    for (const { first, texts } of runs) {
      texts.forEach((_, at) => {
        if (!times.has(first + at)) {
          times.set(first + at, now);
        }
      });
    }
  });
  return times;
}

/** Goes to some rows as the page does. @returns How long one of them had no title. */
async function goTo(
  page: Page,
  titled: ReadonlyMap<number, number>,
  first: number,
): Promise<number> {
  const rows = Array.from({ length: ROWS }, (_, at) => first + at);
  const asked = performance.now();
  page.say('visible', { first, last: first + ROWS - 1, offset: 0 });
  await until(
    'the titles of other rows',
    () => rows.every((row) => titled.has(row)) || undefined,
  );
  const last = Math.max(...rows.map((row) => titled.get(row) ?? asked));
  return Math.max(0, Math.round(last - asked));
}

/**
 * Scrolls down from the top without a rest, as with a wheel, and tells of the rows that were in sight without a title:
 * how many there were, and how long each was so, until it had one or was out of sight.
 */
async function scroll(
  page: Page,
  titled: ReadonlyMap<number, number>,
  count: number,
  speed: number,
): Promise<string> {
  /** When each row came into sight, and when it was seen last. */
  const seen = new Map<number, { readonly from: number; to: number }>();
  const began = performance.now();
  let told = -1;
  for (let now = began; now - began < SCROLL_MS; now = performance.now()) {
    const gone = Math.floor(((now - began) / 1000) * (speed / ROW_HEIGHT));
    const first = Math.min(gone, Math.max(0, count - ROWS));
    if (first !== told) {
      told = first;
      const last = Math.min(count, first + ROWS) - 1;
      page.say('visible', { first, last, offset: 0 });
    }
    for (let row = first; row < Math.min(count, first + ROWS); row++) {
      const one = seen.get(row) ?? { from: now, to: now };
      one.to = now + FRAME_MS;
      seen.set(row, one);
    }
    await pause(FRAME_MS);
  }
  const waits = [...seen]
    .map(
      ([row, { from, to }]) => Math.min(to, titled.get(row) ?? Infinity) - from,
    )
    .filter((ms) => ms > 0)
    .toSorted((one, other) => one - other);
  const middle = waits[Math.floor(waits.length / 2)] ?? 0;
  const share = (100 * waits.length) / seen.size;
  return `speed=${speed} seen=${seen.size} blank=${share.toFixed(1)}% medianMs=${Math.round(middle)} maxMs=${Math.round(waits.at(-1) ?? 0)}`;
}

/** Tells what one opening took, from the press on. */
async function measureOpening(
  round: number,
  measure: (line: string) => void,
): Promise<Page> {
  const page = await openGraph();
  const titled = titleTimes(page);
  await until('the first rows', () => page.last('place'));
  // Titles that come with the rows are those of the rows that the page shows first.
  const [withRows] = (page.last('rows')?.texts ?? []) as readonly Run[];
  const top = withRows?.first ?? 0;
  // The page of the product says it as soon as it has drawn the first rows.
  page.say('visible', { first: top, last: top + ROWS - 1, offset: 0 });
  await until('the first titles', () => withRows ?? page.last('texts'));
  const state = await until('all rows', () => {
    const told = page.last('state')?.state as Message | undefined;
    return told?.reading === 'whole' ? told : undefined;
  });
  const wholeMs = page.since();
  const rows = Number(state.rows);
  for (const speed of SPEEDS) {
    measure(
      `GRAPH_SCROLL round=${round} ${await scroll(page, titled, rows, speed)}`,
    );
  }
  const jumps: number[] = [];
  for (const part of PLACES) {
    const first = Math.floor(Math.max(0, rows - ROWS) * part);
    jumps.push(await goTo(page, titled, first));
  }
  await pause(PULLS_MS);
  const changes = await until('what is not committed', () =>
    page.last('changes'),
  );
  const counts = changes.changes as unknown as Record<string, number>;
  const count = (counts.changed ?? 0) + (counts.untracked ?? 0);
  const at = (kind: string) => {
    const ms = page.firstTimes.get(kind);
    return ms === undefined ? 'none' : String(Math.round(ms));
  };
  measure(
    `GRAPH_OPENING round=${round} rows=${rows} pageReadyMs=${at('ready')} openedMs=${at('opened')} refsMs=${at('refs')} rowsMs=${at('rows')} titlesMs=${withRows === undefined ? at('texts') : at('rows')} allRowsMs=${Math.round(wholeMs)}`,
  );
  // Of the first round no answer is known but what the repository itself tells; later ones find those of the first.
  measure(
    `GRAPH_LATER round=${round} pullAnswers=${round === 1 ? 'new' : 'known'} pullsMs=${at('pulls')} changesMs=${at('changes')} changesRow=${count > 0 ? 'yes' : 'no'} jumpMs=${jumps.join(',')}`,
  );
  return page;
}

/** Measures a repository, which the script names with one of its files; it is only read. */
export async function measureGraph(
  file: string,
  measure: (line: string) => void,
): Promise<void> {
  await open(file, 0);
  const heapMb = () => Math.round(process.memoryUsage().heapUsed / 1024 ** 2);
  const drawingMb = () =>
    drawingBytes()
      .map((bytes) => Math.round(bytes / 1024 ** 2))
      .join('+');
  for (const round of [1, 2, 3]) {
    const before = `heapMb=${heapMb()} drawingMb=${drawingMb()}`;
    const page = await measureOpening(round, measure);
    measure(
      `GRAPH_MEMORY round=${round} before: ${before} after: heapMb=${heapMb()} drawingMb=${drawingMb()}`,
    );
    const search = { isPattern: false, isCaseSensitive: false };
    for (const text of ['fix', '', 'test']) {
      const asked = performance.now();
      const answer = await page.ask('search', { search: { ...search, text } });
      // An empty one ends the search, as when its box is closed.
      if (text !== '') {
        const { count } = answer.rows as { count: number };
        measure(
          `GRAPH_SEARCH round=${round} hits=${count} ms=${Math.round(performance.now() - asked)}`,
        );
      }
    }
    page.panel.dispose();
    await pause(500);
  }
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
}
