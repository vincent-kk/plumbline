import * as vscode from 'vscode';
import {
  BLAME_DEFERRED_CONTEXT_KEY,
  CAN_SHOW_COMMITS_CONTEXT_KEY,
  SHOWS_COMMITS_CONTEXT_KEY,
} from '../../constants/contextKeys';
import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import type { FileBlameLens } from '../fileBlame/createFileBlameLens';
import type { LineCards } from '../hover/createLineCards';
import { shownEditor } from '../documents/utils/shownEditor';
import { createCardKeeper } from './createCardKeeper';
import { createLineTeller } from './createLineTeller';
import { createWaitClock } from './createWaitClock';
import { currentStatus } from './currentStatus';

/** The VS Code command that sets a context key. */
const SET_CONTEXT_COMMAND = 'setContext';
/**
 * Before all others on the right of the status bar, where a longer text grows into the empty middle and moves
 * nothing.
 */
const PLACE = Number.MAX_SAFE_INTEGER;

/**
 * Creates the item of the status bar (card `len-26`), which tells of the commit of the cursor's line. Its first
 * icon is another one only while the user waits for long or has something to do. It also keeps the context
 * keys of the shown document.
 * @param records - The open documents' records, by URI.
 * @param cardOf - Makes the card of a line, for the tooltip.
 * @param fileBlame - Tells whether an editor can have the column of commits, and whether it has.
 * @returns `show`, which brings it up to date, `follow`, for a cursor that moved, and `dispose`.
 */
export function createStatusItem(
  deps: Pick<
    BlameDependencies,
    'commits' | 'menuCommand' | 'nowSeconds' | 'pullRequests' | 'readCutCommits'
  >,
  records: ReadonlyMap<string, DocumentRecord>,
  cardOf: LineCards,
  fileBlame: Pick<FileBlameLens, 'canShowCommits' | 'showsCommits'>,
): vscode.Disposable & { show(): void; follow(): void } {
  const words = PRESENTATION.statusItem;
  const item = vscode.window.createStatusBarItem(
    'plumbline',
    vscode.StatusBarAlignment.Right,
    PLACE,
  );
  item.name = words.name;
  item.command = deps.menuCommand;
  const clock = createWaitClock(() => draw());
  const teller = createLineTeller(deps, records, () => draw());
  const cards = createCardKeeper(records, cardOf, () => draw());
  const follow = () => {
    teller.follow();
    cards.follow();
  };
  const setContext = (key: string, value: boolean) =>
    void vscode.commands.executeCommand(SET_CONTEXT_COMMAND, key, value);
  const draw = () => {
    const editor = shownEditor(records);
    const uri = editor?.document.uri.toString() ?? '';
    const record = records.get(uri);
    const status = currentStatus(record);
    const isTurning = clock.isTurning({
      uri,
      ...(status?.isWait && {
        since: record?.requestedAt ?? performance.now(),
      }),
    });
    const told = status?.isWait && !isTurning ? undefined : status?.text;
    const { problem, usual, waiting } = words.icons;
    // The words are of what is so now; only the icon finishes its turn.
    const icon = isTurning ? waiting : told?.fix ? problem : usual;
    const { key, spoken = '', text = '' } = teller.current() ?? {};
    item.text = `$(${icon}) ${text || words.name}`;
    // The words alone until the card of the same line is made. Another object of the same card would close an open one.
    item.tooltip =
      cards.of(key) ??
      [spoken, ...(told ? [told.text, told.tooltip] : [])]
        .filter(Boolean)
        .join('\n');
    item.accessibilityInformation = {
      label: [spoken || words.name, ...(told ? [told.text] : [])].join(', '),
    };
    if ((vscode.workspace.workspaceFolders ?? []).length > 0) {
      item.show();
    } else {
      item.hide();
    }
    setContext(BLAME_DEFERRED_CONTEXT_KEY, told?.fix?.act === 'fetch');
    setContext(
      CAN_SHOW_COMMITS_CONTEXT_KEY,
      editor !== undefined && fileBlame.canShowCommits(editor),
    );
    setContext(
      SHOWS_COMMITS_CONTEXT_KEY,
      editor !== undefined && fileBlame.showsCommits(editor),
    );
  };
  const listening = deps.pullRequests.onChange(follow);
  return {
    follow,
    show: () => {
      follow();
      draw();
    },
    dispose: () => {
      listening.dispose();
      teller.dispose();
      cards.dispose();
      clock.dispose();
      item.dispose();
    },
  };
}
