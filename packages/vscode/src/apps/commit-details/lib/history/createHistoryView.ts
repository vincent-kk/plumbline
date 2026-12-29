import * as vscode from 'vscode';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { SIDE_BAR_POLICY } from '../../constants/policy';
import type {
  HistoryChange,
  HistoryModel,
  HistoryNode,
  HistorySource,
  HistoryTexts,
  NoHistory,
} from '../../types/history';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import { createStaleClock } from '../createStaleClock';
import { createViewProgress } from '../createViewProgress';
import { historyItem } from './historyItem';
import { historyNodes } from './historyNodes';
import { mayGoOn } from './mayGoOn';
import { placeOfRest } from './placeOfRest';
import { remarkItem } from './remarkItem';
import { historyRow, type HistoryRow } from './historyRow';

const NOTHING_LISTED = { entries: [], truncated: false };

type ChangeNode = Extract<HistoryNode, { kind: 'change' }>;

/** A commit of the list, with the page of its pull request. */
export interface FoundChange {
  readonly worktree: RepoWorktree;
  readonly change: HistoryChange;
  readonly pullUrl?: string;
}

/** A list of the commits that changed something. */
export interface HistoryView extends vscode.Disposable {
  /** Shows the history of this place, or what stands in for it, while the view is visible. */
  follow(wanted: HistorySource | NoHistory): void;
  /** Whether it waits for what the cursor is about. */
  isWaiting(): boolean;
  /** Draws it again, as after an answer about a pull request. */
  draw(): void;
  /** Reads a history again whose end was missing or that failed in a changed repository. */
  forget(wt: RepoWorktree): void;
  /** Reads the rest of a history that may go on, once its row is pressed. */
  fetchRest(asked: unknown): void;
  /** Finds the commit that a row or its command names. */
  find(asked: unknown): FoundChange | undefined;
  /** The label and the detail of each row, for tests. */
  shown(): readonly { readonly text: string; readonly detail?: string }[];
}

/** Creates the list. Nothing is read while it is not visible. */
export function createHistoryView(
  {
    fetchHistoryCommand,
    nowSeconds,
    openHistoryCommand,
    pullRequests,
  }: SideBarDependencies,
  texts: HistoryTexts,
): HistoryView {
  const { id, none } = texts;
  const changed = new vscode.EventEmitter<void>();
  const progress = createViewProgress(id);
  let wanted: HistorySource | NoHistory = { kind: 'waiting' };
  let last: HistoryModel = { kind: 'note', text: '' };
  let reading: { key: string; end: () => void } | undefined;
  let nodes: readonly HistoryNode[] = [];
  /** Whether an answer about a pull request came since the rows were written, and when they were. */
  let isOutdated = false;
  let minute = 0;
  const minuteNow = () => Math.floor(nowSeconds() / 60);
  const listening = pullRequests.onChange(({ gitDir }) => {
    isOutdated ||= last.kind === 'rows' && last.worktree.gitDir === gitDir;
  });
  /** What the rows said when they were given last. */
  let said = '';
  let isWatching = false;
  const unwatch = () => {
    if (isWatching) {
      isWatching = false;
      pullRequests.unwatch(id);
    }
  };
  /** How long rows of another place have been in sight. */
  const stale = createStaleClock(() => {
    if (wanted.kind === 'source' && !isFor(wanted.key)) {
      show({ kind: 'waiting' });
    }
  });
  /** How long the whole history has been waited for. */
  const slow = createStaleClock(progress.show);
  const rest = () => {
    stale.stop();
    slow.stop();
    progress.stop();
  };
  const isFor = (key: string) => 'key' in last && last.key === key;
  const rowOf = ({ change, commit }: ChangeNode): HistoryRow => {
    const worktree = last.kind === 'rows' ? last.worktree : undefined;
    const trace = worktree && pullRequests.get(worktree, commit);
    return historyRow(change, trace, nowSeconds());
  };
  const view = vscode.window.createTreeView<HistoryNode>(id, {
    treeDataProvider: {
      onDidChangeTreeData: changed.event,
      getTreeItem: (node) =>
        node.kind === 'change'
          ? historyItem(node, rowOf(node), openHistoryCommand)
          : remarkItem(node),
      getChildren: (node) => (node === undefined ? [...nodes] : []),
    },
  });
  /** Gives the rows again when they say something else. */
  const write = () => {
    isOutdated = false;
    minute = minuteNow();
    const now = JSON.stringify(
      nodes.map((node) => (node.kind === 'change' ? rowOf(node) : node)),
    );
    if (now !== said) {
      said = now;
      changed.fire();
    }
  };
  const redraw = () => {
    if (isOutdated || minute !== minuteNow()) {
      write();
    }
  };
  const show = (model: HistoryModel) => {
    last = model;
    nodes = historyNodes(model, texts, fetchHistoryCommand);
    const isEmpty =
      model.kind === 'rows' && model.isWhole && nodes.length === 0;
    const own =
      model.kind === 'rows'
        ? model.texts
        : model.kind === 'waiting' && wanted.kind === 'source'
          ? wanted.texts
          : undefined;
    view.message =
      model.kind === 'note'
        ? model.text
        : isEmpty
          ? (own?.none ?? none)
          : undefined;
    // Beside the title of the view.
    view.description = own?.about;
    // The commit of a line that the cursor only passes is not looked up.
    if (model.kind === 'rows' && model.isWhole) {
      const commits = model.list.entries.map(({ commit }) => commit);
      const top = commits.slice(0, SIDE_BAR_POLICY.historyLookUpMax);
      const knownOnly = commits.slice(SIDE_BAR_POLICY.historyLookUpMax);
      isWatching = true;
      pullRequests.watch(id, model.worktree, top, { knownOnly });
    } else {
      unwatch();
    }
    if (model.kind === 'waiting') {
      progress.show();
    } else if (model.kind === 'rows' && !model.isWhole) {
      stale.stop();
    } else {
      rest();
    }
    write();
  };
  const stopReading = () => {
    reading?.end();
    reading = undefined;
  };
  /** @param fetch - Reads it in place of the source's own reading, when the user has asked for the rest. */
  const begin = (source: HistorySource, fetch?: HistorySource['fetch']) => {
    stopReading();
    const { key, restMs, texts: own, worktree } = source;
    const rows = {
      kind: 'rows',
      key,
      worktree,
      ...(own && { texts: own }),
    } as const;
    /** Rows that are here already are not taken away for fewer ones. */
    const isAnew = isFor(key);
    const controller = new AbortController();
    const { signal } = controller;
    const read = async () => {
      const list = await (fetch ?? source.read)(signal, (entries) => {
        if (!signal.aborted && !isAnew) {
          show({
            ...rows,
            list: { entries, truncated: false },
            isWhole: false,
          });
        }
      });
      if (!signal.aborted) {
        reading = undefined;
        const known = { ...rows, isWhole: true };
        const before =
          last.kind === 'rows' && isFor(key) ? last.list : NOTHING_LISTED;
        show(
          list === undefined
            ? {
                ...{ ...known, list: before },
                ...(fetch ? { rest: 'failed' } : { isFailed: true }),
              }
            : {
                ...{ ...known, list },
                ...(fetch && { restCommit: placeOfRest(before, list) }),
              },
        );
      }
    };
    const timer = setTimeout(() => void read(), restMs);
    reading = {
      key,
      end: () => {
        clearTimeout(timer);
        controller.abort();
      },
    };
    if (!isFor(key)) {
      stale.start();
      slow.start();
      void source.first?.().then((change) => {
        if (change !== undefined && !signal.aborted && !isFor(key)) {
          const list = { entries: [change], truncated: false };
          show({ ...rows, list, isWhole: false });
        }
      });
    }
  };
  const draw = () => {
    if (!view.visible) {
      stopReading();
      rest();
      unwatch();
      return;
    }
    if (wanted.kind !== 'source') {
      stopReading();
      if (JSON.stringify(wanted) !== JSON.stringify(last)) {
        show(wanted);
      } else if (wanted.kind === 'note') {
        rest();
      } else {
        // The bar ended when the view went out of sight.
        progress.show();
      }
      return;
    }
    const isKnown = isFor(wanted.key) && last.kind === 'rows' && last.isWhole;
    if (isKnown) {
      stopReading();
      rest();
      redraw();
    } else if (reading?.key === wanted.key) {
      redraw();
    } else {
      begin(wanted);
    }
  };
  /** Has what is shown read again without taking it away meanwhile. */
  const outdate = () => {
    if (last.kind === 'rows') {
      last = { ...last, isWhole: false };
    }
  };
  const isFailed = () => last.kind === 'rows' && last.isFailed === true;
  const watching = view.onDidChangeVisibility(() => {
    if (isFailed()) {
      outdate();
    } else if (view.visible && last.kind === 'rows') {
      show(last);
      if (!last.isWhole) {
        slow.start();
      }
    }
    draw();
  });
  return {
    follow: (next) => {
      wanted = next;
      draw();
    },
    draw,
    isWaiting: () => wanted.kind === 'waiting',
    forget: ({ gitDir }) => {
      if (last.kind !== 'rows' || last.worktree.gitDir !== gitDir) {
        return;
      }
      const isCut = last.list.entries.some(
        ({ parentIsMissing }) => parentIsMissing,
      );
      if (isCut || isFailed()) {
        outdate();
        draw();
      }
    },
    fetchRest: (asked) => {
      const isAsked =
        typeof asked === 'object' &&
        asked !== null &&
        'view' in asked &&
        asked.view === id;
      if (
        isAsked &&
        last.kind === 'rows' &&
        last.isWhole &&
        mayGoOn(last.list.entries) &&
        wanted.kind === 'source' &&
        wanted.fetch !== undefined &&
        isFor(wanted.key)
      ) {
        show({ ...last, isWhole: false, rest: 'fetching' });
        begin(wanted, wanted.fetch);
        slow.start();
      }
    },
    find: (asked) => {
      if (
        typeof asked !== 'object' ||
        asked === null ||
        !('view' in asked && 'commit' in asked) ||
        asked.view !== id ||
        last.kind !== 'rows'
      ) {
        return undefined;
      }
      const { list, worktree } = last;
      const change = list.entries.find(({ commit }) => commit === asked.commit);
      if (change === undefined) {
        return undefined;
      }
      const trace = pullRequests.get(worktree, change.commit);
      const { pullUrl } = historyRow(change, trace, nowSeconds());
      return { worktree, change, ...(pullUrl !== undefined && { pullUrl }) };
    },
    shown: () =>
      nodes.map((node) => {
        if (node.kind !== 'change') {
          return { text: node.text };
        }
        const { detail, label } = rowOf(node);
        return { text: label, detail };
      }),
    dispose: () => {
      stopReading();
      rest();
      [listening, watching, view, changed].forEach((one) => one.dispose());
    },
  };
}
