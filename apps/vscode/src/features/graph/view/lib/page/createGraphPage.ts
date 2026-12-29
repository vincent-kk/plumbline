import type { HostMessage } from '#vscode/features/graph/host';
import { BAR_WORDS } from '../../constants/barWords';
import { HOST_REFUSALS } from '../../constants/refusals';
import { SEEK_WORDS } from '../../constants/seekWords';
import { createGraphModel } from '../model/createGraphModel';
import { createRefreshing } from '../model/createRefreshing';
import { createSought } from '../model/createSought';
import { createSpeaker } from '../model/createSpeaker';
import { commitName } from '../words/commitName';
import { seekNote } from '../words/seekNote';
import { shortId } from '#vscode/tools/commit-facts';
import { createCommitDetails } from './createCommitDetails';
import { createRowsView } from './createRowsView';
import { createPressHold, element } from '#vscode/tools/page-kit/elements';
import { hearPointer } from './hearPointer';
import { keepFocus } from './keepFocus';
import { leftNote } from '../words/leftNote';
import { showPick } from './showPick';
import { hearKeys } from './parts/hearKeys';
import { hearLeaving } from './parts/hearLeaving';
import { createMenus } from './parts/createMenus';
import { createBar } from './parts/createBar';
import { createSearch } from './parts/createSearch';
import { createRepositoryFacts } from '../model/createRepositoryFacts';
import { createOperationDesk } from './parts/createOperationDesk';
import { createPicking } from './parts/createPicking';

/** Each kind of message by its name; a type of this form lets the compiler see that a message fits what takes it. */
type ByKind = {
  readonly [K in HostMessage['kind']]: Extract<
    HostMessage,
    { readonly kind: K }
  >;
};
type Told<K extends HostMessage['kind']> = ByKind[K];

/** What the page of the graph is made with. */
export interface GraphPageNeeds {
  /** What everything is put into. */
  readonly page: HTMLElement;
  /** Sends a message to the host. */
  readonly post: (message: object) => void;
}

/** The page of the graph. */
export interface GraphPage {
  take(message: HostMessage): void;
  /** Draws the lanes again, as after a change of the theme. */
  redraw(): void;
}

/** Creates the page, which waits for `opened`, and joins what each part of it does with the others. */
export function createGraphPage({ page, post }: GraphPageNeeds): GraphPage {
  const isMac = navigator.userAgent.includes('Mac');
  const model = createGraphModel();
  const speaker = createSpeaker(post);
  const { say } = speaker;
  const facts = createRepositoryFacts();
  const copy = (text: string) =>
    void navigator.clipboard
      .writeText(text)
      .catch(() => hint(BAR_WORDS.notCopied));
  /** Says why nothing was done, where it takes no room from the graph. */
  const hint = (text: string) =>
    void say({ kind: 'notify', tone: 'attention', text, buttons: [] });

  const nameOf = (id: string) => commitName(id, model.titleOf(id));
  const desk = createOperationDesk(page, {
    ...{ model, facts, speaker, nameOf, hint },
    onTurn: (...how) => bar.turn(...how),
    onUndoable: (of) => bar.allowUndo(of),
    onLeave: () => list.root.focus(),
  });

  const view = createRowsView({
    model,
    mark: (row, made) => {
      showPick(made, picks.of(row));
      search.mark(row, made);
    },
    onVisible: say,
    onWidths: (widths) => {
      if (facts.opened !== undefined) {
        const { author, commit, date } = facts.opened.columns;
        const columns = { author, commit, date, ...widths };
        facts.keepColumns(columns);
        say({ kind: 'columns', columns });
      }
    },
  });
  const { list } = view;
  const { root: scroller } = list;
  const picking = createPicking(page, list, {
    ...{ model, say, hint, commandKey: isMac ? '⌘' : 'Ctrl' },
    onSeveral: () => details.open(undefined),
    onPlan: desk.rewrite,
    isRewriting: () => desk.isRunning('rewrite'),
  });
  const { chosen, line, movingOf, picks } = picking;
  /** Goes where the user wants to, which gives up what another view named. */
  const go = (row: number) => {
    sought.leave();
    picking.go(row);
  };
  const search = createSearch(list, {
    ...{ model, say, onGo: go },
    pickedRow: () => picks.picked?.row,
    onOpen: (isOpen) => bar.tellFinding(isOpen),
  });
  view.head.append(line.root, desk.runs, search.root);

  const details = createCommitDetails(list, model, {
    say,
    filesView: () => facts.opened?.filesView,
    hint,
    openMenu: (items, point, back) => menus.openAt(items, point, back),
  });

  const sought = createSought({
    shown: () => model.shown,
    onFound: (row) => {
      picks.pick(row);
      details.bring(row);
      // Moves nothing but a row that the box of the search covers.
      list.reveal(row);
      scroller.focus();
    },
    onWait: (commit) =>
      desk.wait(
        commit === undefined
          ? undefined
          : {
              text: `${SEEK_WORDS.waiting} ${shortId(commit)}`,
              onCancel: () => sought.leave(),
            },
      ),
    onEnd: (seek) => void say({ kind: 'notify', ...seekNote(seek) }),
  });
  hearLeaving(page, scroller, sought.leave);

  const menus = createMenus(page, {
    ...{ model, chosen, movingOf, nameOf, say, copy, ask: desk.start },
    refs: () => facts.refs,
    compare: details.compare,
    hint,
    onLeave: () => scroller.focus(),
  });
  hearPointer(list, {
    ...{ picks, onMenu: menus.showRow, onToggle: details.toggle },
    hasDragged: picking.hasDragged,
    onPick: picking.pick,
    isCommand: ({ ctrlKey, metaKey }) => (isMac ? metaKey : ctrlKey),
    labelsOf: (row) => model.factsOf(row).labels,
    onSwitch: ({ kind, ref, remote: at = '' }) => {
      if (kind === 'local') {
        desk.startAlone('switch-branch', ref);
      } else if (kind === 'remote') {
        desk.start('track-branch', { commit: '', ref, remote: at });
      }
    },
  });
  hearKeys(page, list, {
    ...{ picks, details, onPick: picking.pick, onGo: go },
    shown: () => model.shown,
    onMove: (row, by) => picking.move(chosen(row)?.commits ?? [], by),
    onMenu: (row) => menus.showRow(row, undefined, view.pointAt(row)),
    onFind: search.open,
  });

  const refreshing = createRefreshing((state) => bar.turn('refresh', state), {
    now: () => performance.now(),
    later: (what, ms) => {
      const timer = window.setTimeout(what, ms);
      return () => window.clearTimeout(timer);
    },
  });
  const bar = createBar(page, list, {
    ...{ facts, model, say, onGo: go, onFind: search.open },
    openMenu: menus.openAt,
    onColumns: view.showColumns,
    onOperation: desk.press,
    onUndo: desk.undoLast,
    onRefresh: () => refreshing.press(say({ kind: 'refresh' })),
  });

  // Shown until the first rows are here. It says so to a screen reader only.
  const progress = element('div', {
    ...{ class: 'progress', role: 'progressbar', label: BAR_WORDS.reading },
  });
  page.append(progress, bar.root, desk.root, view.root);

  /** Draws what a message about the graph changed. */
  const draw = (message: HostMessage) => {
    const kept = view.place(details.openId);
    const { rows, texts = [] } = model.take(message);
    if (rows === 'begun') {
      view.begin();
    } else if (rows === 'more') {
      view.more();
    } else if (rows === 'moved' || rows === 'named') {
      picking.settle();
      search.settle();
      // The details take room among the rows, so they are in their place before the top is held.
      details.settle();
      view.moved(kept);
    }
    if (message.kind === 'own') {
      picking.settle();
    }
    texts.forEach(list.refill);
    // What stood below the rows that were read by then is found with the later ones, or is gone with the last.
    const isLater =
      rows === 'more' || (message.kind === 'state' && rows === undefined);
    if (isLater && (details.isAway || picks.isAway)) {
      picking.settle();
      details.settle();
      view.moved(kept);
    }
    if (message.kind === 'state' && rows === undefined) {
      view.more();
    }
    progress.hidden =
      model.shown !== undefined || facts.opened?.place === undefined;
    desk.stand();
    sought.look();
  };
  /**
   * Lets go of all that is about the repository that was shown before.
   * @returns What the user wrote in a question that was still open.
   */
  const forget = () => {
    sought.leave();
    menus.forget();
    bar.forget();
    const question = page.querySelector('dialog');
    const written = question === null ? undefined : desk.written();
    if (question !== null) {
      keepFocus(
        question,
        () => question.remove(),
        () => scroller.focus(),
      );
    }
    details.open(undefined);
    picking.reset();
    desk.reset();
    refreshing.end();
    return written;
  };

  const relist = (message: Told<'repositories' | 'form' | 'branches'>) => {
    facts.take(message);
    bar.show();
  };
  const take: {
    readonly [K in HostMessage['kind']]: (message: Told<K>) => void;
  } = {
    opened: (message) => {
      const written = forget();
      facts.take(message);
      view.showColumns(message.columns);
      speaker.open(message.token);
      search.limit(message.limits.queryMax);
      search.searchAgain();
      view.clear();
      draw(message);
      picking.settle();
      details.settle();
      view.redraw();
      bar.show();
      if (written !== undefined) {
        say({ kind: 'notify', ...leftNote(written) });
      }
    },
    repositories: (message) => {
      relist(message);
      desk.stand();
    },
    ...{ form: relist, branches: relist },
    'files-view': (message) => {
      facts.take(message);
      details.viewChanged();
    },
    refs: (message) => {
      facts.take(message);
      draw(message);
      bar.show();
    },
    ...{ rows: draw, place: draw, own: draw },
    state: (message) => {
      draw(message);
      refreshing.read(message.state.reading);
    },
    ...{ texts: draw, changes: draw },
    'pull-request': menus.takePull,
    // The page finds what is picked by its ids.
    selection: () => undefined,
    ...{ preview: desk.take, step: desk.take, undo: desk.take },
    'note-act': (message) =>
      message.act.kind === 'unfilter'
        ? bar.unfilter(message.act)
        : desk.take(message),
    seek: (message) => {
      if (message.why === undefined) {
        search.stay();
      }
      sought.take(message);
    },
    'run-ended': (message) => {
      desk.take(message);
      if (message.operation === 'rewrite' && 'done' in message.answer) {
        picking.narrow();
      }
    },
    ...{ details: details.take, files: details.take },
    ...{ piece: details.take, compared: details.take },
    found: search.takeFound,
    done: ({ request }) => {
      refreshing.hear(request);
      speaker.wasPressed(request);
    },
    refused: ({ reason, request }) => {
      desk.drop(request, HOST_REFUSALS[reason]);
      details.drop(request);
      menus.drop(request);
      search.drop(request);
      refreshing.drop(request);
      if (facts.drop(request)) {
        bar.show();
      }
      if (speaker.wasPressed(request)) {
        hint(HOST_REFUSALS[reason]);
      }
    },
  };
  /** The message is of the kind that names what takes it. */
  const hear = <K extends HostMessage['kind']>(kind: K, message: Told<K>) =>
    take[kind](message);
  /** What came while the user holds a button. A press names a row by its place, so the model waits as well as the drawing. */
  const waiting: HostMessage[] = [];
  const isPressing = createPressHold(() =>
    waiting.splice(0).forEach((message) => hear(message.kind, message)),
  );
  return {
    redraw: view.redraw,
    take: (message) => {
      if (isPressing()) {
        waiting.push(message);
      } else {
        hear(message.kind, message);
      }
    },
  };
}
