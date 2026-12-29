import type { GraphHead } from '@plumbline/core/features/graph/data';
import type { GraphFilters } from '#vscode/features/graph/host';
import { BAR_WORDS } from '../../constants/barWords';
import type { IconName, Turning } from '#vscode/tools/page-kit';
import { barTexts } from '../words/barTexts';
import { counted } from '../words/counted';
import {
  element,
  icon,
  setLabel,
  setText,
  turnIcon,
} from '#vscode/tools/page-kit/elements';
import { keepFocus } from './keepFocus';
import type { TurningTool } from '../model/createTurns';
import type { Point } from '#vscode/features/graph/view/types/point';

/** What the bar shows of the repository. */
export interface BarFacts {
  /** The name of the repository. */
  readonly repository: string;
  /** Whether there is another one to choose. */
  readonly canChoose: boolean;
  readonly filters: GraphFilters;
  /** Whether all branches are known, so that some can be picked. */
  readonly canPick: boolean;
  /** How many picked branches are shown alone, whatever the filters hide; none for all of them. */
  readonly picked: number;
  /** Missing until the references were read. */
  readonly head?: GraphHead;
  readonly distance?: { readonly ahead: number; readonly behind: number };
  /** The whole name of what the branch follows, when its remote has that no more. */
  readonly goneUpstream?: string;
}

/** What the presses in the bar do. */
export interface BarNeeds {
  /** @param point - Where a list of them begins. */
  readonly onRepository: (point: {
    readonly x: number;
    readonly y: number;
  }) => void;
  /** @param button - What was pressed, below which the list of them opens. */
  readonly onBranches: (button: HTMLElement) => void;
  readonly onFilters: (filters: GraphFilters) => void;
  /** Opens the box of the search. */
  readonly onFind: () => void;
  readonly onOperation: (operation: 'fetch' | 'pull' | 'push-branch') => void;
  readonly onRefresh: () => void;
  readonly onUndo: () => void;
  /** @param point - Where the menu begins. */
  readonly onMore: (point: Point) => void;
  readonly onHead: () => void;
}

/** The bar above the graph. */
export interface Toolbar {
  readonly root: HTMLElement;
  /**
   * Names `Undo` by the last rewrite while that can be taken back. Else it is disabled and keeps its place, so
   * that no other button moves when an operation ends.
   */
  allowUndo(of: 'join' | 'move' | undefined): void;
  /** Shows other facts in the same buttons, so that the focus stays where it is. */
  show(facts: BarFacts): void;
  /** Shows in the icon of a button that what it began runs, or was done; without a state it is as before. */
  turn(name: TurningTool, state?: Turning): void;
  /** Tells whether the box of the search is open. */
  tellFinding(isOpen: boolean): void;
}

/**
 * A button with an icon, whose word and name can change.
 * @param does - A word that is shown beside the icon while the bar has room.
 */
const tool = (
  name: IconName,
  onPress: (event: MouseEvent) => void,
  does?: string,
) => {
  const word = element('span', { class: 'word' });
  const beside =
    does === undefined ? [] : [element('span', { class: 'does' }, does)];
  const root = element('button', { onPress }, icon(name), ...beside, word);
  return {
    root,
    set: (title: string, text = '') => {
      root.title = title;
      setLabel(root, title);
      setText(word, text);
      word.hidden = text === '';
    },
  };
};
const named = (
  name: IconName,
  title: string,
  onPress: (event: MouseEvent) => void,
  does?: string,
) => {
  const made = tool(name, onPress, does);
  made.set(title);
  return made.root;
};
/** A button that is on or off, which a mark tells as well as a color. */
const toggle = (word: string, onPress: () => void) => {
  const mark = icon('check');
  const root = element('button', { class: 'toggle', onPress }, mark, word);
  const set = (isOn: boolean) => {
    root.setAttribute('aria-pressed', String(isOn));
    mark.hidden = !isOn;
  };
  set(false);
  return { root, set };
};
const edge = () => element('span', { class: 'edge' });
/**
 * Creates the bar: the repository and its branches, the filters, and then the search and what is done with a remote.
 */
export function createToolbar(needs: BarNeeds): Toolbar {
  let facts: BarFacts | undefined;
  const filter =
    (field: 'hidesInactive' | 'hidesLocal' | 'hidesRemote') => () => {
      if (facts !== undefined) {
        const { filters } = facts;
        needs.onFilters({ ...filters, [field]: !filters[field] });
      }
    };
  const repository = tool('repo', () => {
    const { bottom: y, left: x } = repository.root.getBoundingClientRect();
    needs.onRepository({ x, y });
  });
  const branches = tool('git-branch', () => needs.onBranches(branches.root));
  branches.root.setAttribute('aria-haspopup', 'dialog');
  branches.root.setAttribute('aria-expanded', 'false');
  branches.root.append(icon('chevron-down'));
  const inactive = toggle(BAR_WORDS.hideInactive, filter('hidesInactive'));
  const local = toggle(BAR_WORDS.hideLocal, filter('hidesLocal'));
  const remote = toggle(BAR_WORDS.hideRemote, filter('hidesRemote'));
  const { operations } = BAR_WORDS;
  const pull = tool(
    'repo-pull',
    () => needs.onOperation('pull'),
    operations.pull,
  );
  const push = tool(
    'repo-push',
    () => needs.onOperation('push-branch'),
    operations.push,
  );
  const fetch = named(
    'cloud-download',
    BAR_WORDS.fetch,
    () => needs.onOperation('fetch'),
    operations.fetch,
  );
  const refresh = named('refresh', BAR_WORDS.refresh, needs.onRefresh);
  const turns: Readonly<Record<TurningTool, ReturnType<typeof turnIcon>>> = {
    fetch: turnIcon(fetch, 'cloud-download'),
    pull: turnIcon(pull.root, 'repo-pull'),
    push: turnIcon(push.root, 'repo-push'),
    refresh: turnIcon(refresh, 'refresh', true),
  };
  const head = tool('target', needs.onHead);
  const undo = tool('discard', needs.onUndo);
  [branches, pull, push, head, undo].forEach(({ root: made }) => {
    made.classList.add('dims');
    made.disabled = true;
  });
  undo.set(BAR_WORDS.undo.none);

  const find = named('search', BAR_WORDS.findLabel, needs.onFind);
  find.setAttribute('aria-expanded', 'false');
  const more = named('ellipsis', BAR_WORDS.view, () => {
    const { bottom: y, right: x } = more.getBoundingClientRect();
    needs.onMore({ x, y });
  });
  more.setAttribute('aria-haspopup', 'menu');
  const root = element(
    'div',
    { class: 'bar', role: 'toolbar', label: BAR_WORDS.bar },
    ...[repository.root, branches.root, edge()],
    ...[inactive.root, local.root, remote.root],
    // They go to a line of their own together when the bar has no room for all.
    element(
      'span',
      { class: 'tools' },
      ...[find, fetch, pull.root, push.root, undo.root],
      ...[refresh, head.root, more],
    ),
  );
  /** Enables a button or dims it in its place; the focus goes on to the next one rather than be lost. */
  const allow = (made: HTMLButtonElement, isAllowed: boolean) =>
    keepFocus(
      root,
      () => {
        made.disabled = !isAllowed;
      },
      () => repository.root.focus(),
    );
  return {
    root,
    turn: (name, state) => turns[name](state),
    allowUndo: (of) => {
      allow(undo.root, of !== undefined);
      undo.set(BAR_WORDS.undo[of ?? 'none']);
    },
    show: (next) => {
      facts = next;
      const { canPick, filters, picked } = next;
      const isPicking = picked > 0;
      repository.set(BAR_WORDS.repository, next.repository);
      allow(repository.root, next.canChoose);
      branches.set(
        canPick
          ? BAR_WORDS.branches
          : `${BAR_WORDS.branches}: ${BAR_WORDS.obstacles.unread}`,
        picked === 0
          ? BAR_WORDS.allBranches
          : counted(picked, 'branch', 'branches'),
      );
      allow(branches.root, canPick);
      const old = `Hides branches without a commit for ${filters.inactiveDays} days`;
      inactive.set(filters.hidesInactive);
      local.set(filters.hidesLocal);
      remote.set(filters.hidesRemote);
      [inactive, local, remote].forEach(({ root: made }) => {
        const title = made === inactive.root ? old : '';
        made.title = isPicking ? BAR_WORDS.resting : title;
        allow(made, !isPicking);
      });
      const texts = barTexts(next.head, next.distance, next.goneUpstream);
      for (const [made, { isWaiting, title }] of [
        [pull, texts.pull],
        [push, texts.push],
      ] as const) {
        made.set(title);
        made.root.classList.toggle('waits', isWaiting);
      }
      allow(pull.root, texts.isOnBranch);
      allow(push.root, texts.isOnBranch);
      allow(head.root, texts.isSomewhere);
      head.set(texts.goTo);
    },
    tellFinding: (isOpen) => find.setAttribute('aria-expanded', String(isOpen)),
  };
}
