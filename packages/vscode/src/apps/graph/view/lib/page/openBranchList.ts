import { element, icon } from '#vscode/tools/page-kit/elements';
import { BAR_WORDS } from '../../constants/barWords';
import type { BranchesTold, BranchRow } from '../../types/branchRow';
import { branchesOnTop } from '../model/branches/branchesOnTop';
import { branchRows } from '../model/branches/branchRows';
import { groupBranches } from '../model/branches/groupBranches';
import { hasWords } from '../model/branches/hasWords';
import { isChosen } from '../model/branches/isChosen';
import { pressBranch } from '../model/branches/pressBranch';
import { hearListKeys } from './branchList/hearListKeys';
import { drawChoice } from './branchList/drawChoice';

/** What the list shows. */
export interface BranchChoice {
  readonly told: BranchesTold;
  /** The whole names of those that are shown alone; none for all of them. */
  readonly chosen: ReadonlySet<string>;
}

/** What its presses do. */
export interface BranchListNeeds {
  /** Hears after each press what is chosen by it, none for all branches, and has the list show that. */
  readonly onChoose: (refs: readonly string[]) => void;
  /** Called once it is gone. */
  readonly onClose: () => void;
}

/** The list while it is open. */
export interface BranchList {
  /** Shows other branches, and what is chosen now; the field and the place in the list stay. */
  show(choice: BranchChoice): void;
  close(): void;
}

/** The room that is left below it, in pixels. */
const MARGIN = 8;
/** It is no higher, so that the graph is seen beside and below it. */
const MOST_HEIGHT = 460;

/**
 * Opens the list of branches below its button. A press on a branch chooses it or lets go of it at once, and the list stays; `Escape`
 * and a press elsewhere close it. What is chosen stands on top from its opening on, and no row changes its place by a press. The keys stay
 * in the field, and the arrows move a mark among the branches.
 * @param place - What it is put into.
 * @param button - Opens and closes it, so a press on it is none elsewhere.
 */
export function openBranchList(
  place: HTMLElement,
  button: HTMLElement,
  first: BranchChoice,
  { onChoose, onClose }: BranchListNeeds,
): BranchList {
  const onTop = branchesOnTop(branchRows(first.told), first.chosen);
  let { chosen } = first;
  let rows: readonly {
    readonly row?: BranchRow;
    readonly made: HTMLElement;
  }[] = [];
  const input = element('input', { label: BAR_WORDS.findBranch });
  input.placeholder = BAR_WORDS.findBranch;
  const choices = element('div', {
    ...{ class: 'choices', role: 'listbox', label: BAR_WORDS.branches },
  });
  choices.id = 'branch-choices';
  choices.setAttribute('aria-multiselectable', 'true');
  const none = element(
    'p',
    { class: 'none', role: 'status' },
    BAR_WORDS.noBranch,
  );
  const root = element(
    'div',
    { class: 'branches', role: 'dialog', label: BAR_WORDS.branches },
    element('div', { class: 'look' }, icon('search'), input),
    ...[choices, none],
  );

  const mark = () =>
    rows.forEach(({ made, row }) => {
      const isOn =
        row === undefined ? chosen.size === 0 : isChosen(row, chosen);
      made.setAttribute('aria-selected', String(isOn));
    });
  const keys = hearListKeys(input, () =>
    rows.flatMap(({ made }) => (made.hidden ? [] : [made])),
  );
  /** @param isTyped - Whether other words were typed. */
  const filter = (isTyped: boolean) => {
    const query = input.value.trim();
    rows.forEach(({ made, row }) => {
      const names = [row, ...(row?.joined ?? [])].map((one) => one?.name);
      made.hidden = !names.some((name) => hasWords(name ?? '', query));
    });
    for (const group of choices.children) {
      const isEmpty = [...group.children].every((one) =>
        one.hasAttribute('hidden'),
      );
      group.toggleAttribute('hidden', isEmpty);
    }
    none.hidden = rows.some(({ made }) => !made.hidden);
    keys.settle(query !== '', isTyped);
  };
  const placesNow = () =>
    rows.flatMap(({ made }) =>
      made.hidden
        ? []
        : [{ id: made.id, top: made.getBoundingClientRect().top }],
    );
  /**
   * The rows by how near they are to the one under the pointer, or else to the first one in sight. The nearest that is still there stays in its
   * place when others come or go: the one under the pointer can go too, as when it becomes one with another.
   */
  const held = () => {
    const edge = (
      choices.querySelector('.choice:hover') ?? choices
    ).getBoundingClientRect().top;
    const far = ({ top }: { readonly top: number }) => Math.abs(top - edge);
    return placesNow().toSorted((one, other) => far(one) - far(other));
  };
  const draw = (told: BranchesTold) => {
    const before = held();
    const { local, remote, top } = groupBranches(branchRows(told), onTop);
    const lineOf = (row?: BranchRow) => ({
      ...(row && { row }),
      made: drawChoice(row, () => onChoose(pressBranch(row, chosen))),
    });
    const all = lineOf();
    const groups = (
      [
        [top, BAR_WORDS.chosenBranches],
        [local, BAR_WORDS.localBranches],
        [remote, BAR_WORDS.remoteBranches],
      ] as const
    ).map(([given, label]) => ({ label, lines: given.map(lineOf) }));
    rows = [all, ...groups.flatMap(({ lines }) => lines)];
    choices.replaceChildren(
      element('div', {}, all.made),
      ...groups.map(({ label, lines }) =>
        element(
          'div',
          { role: 'group', label },
          ...lines.map(({ made }) => made),
        ),
      ),
    );
    filter(false);
    const now = new Map(placesNow().map(({ id, top }) => [id, top]));
    const same = before.find(({ id }) => now.has(id));
    if (same !== undefined) {
      choices.scrollTop += (now.get(same.id) ?? 0) - same.top;
    }
  };
  let drawn: BranchesTold | undefined;
  const show = ({ chosen: next, told }: BranchChoice) => {
    chosen = next;
    if (told !== drawn) {
      drawn = told;
      draw(told);
    }
    mark();
  };
  /** Puts it below its button, inside of the window. */
  const settle = () => {
    const { bottom, left } = button.getBoundingClientRect();
    root.style.left = `${Math.max(4, Math.min(left, innerWidth - root.offsetWidth - 4))}px`;
    root.style.top = `${bottom + 2}px`;
    root.style.maxHeight = `min(${MOST_HEIGHT}px, calc(100vh - ${bottom + 2 + MARGIN}px))`;
  };

  const close = () => {
    if (root.isConnected) {
      root.remove();
      document.removeEventListener('pointerdown', closeOutside, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', settle);
      button.setAttribute('aria-expanded', 'false');
      onClose();
    }
  };
  const closeOutside = ({ target }: PointerEvent) => {
    const isInside =
      target instanceof Node &&
      (root.contains(target) || button.contains(target));
    if (!isInside) {
      close();
    }
  };
  input.addEventListener('input', () => filter(true));
  // The keys stay in the field, whatever is pressed.
  root.addEventListener('mousedown', (event) => {
    if (event.target !== input) {
      event.preventDefault();
    }
  });
  root.addEventListener('keydown', (event) => {
    if ((event.key === 'Escape' || event.key === 'Tab') && !event.isComposing) {
      event.preventDefault();
      close();
    }
    event.stopPropagation();
  });

  place.append(root);
  settle();
  document.addEventListener('pointerdown', closeOutside, true);
  window.addEventListener('blur', close);
  // The bar can take another line for its buttons then.
  window.addEventListener('resize', settle);
  button.setAttribute('aria-expanded', 'true');
  show(first);
  input.focus();
  return { show, close };
}
