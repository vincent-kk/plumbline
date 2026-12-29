import type {
  GraphColumns,
  GraphForm,
  NoteAct,
} from '#vscode/features/graph/host';
import { unfiltered } from '#vscode/features/graph/host/lib/session/unfiltered';
import { BAR_WORDS } from '#vscode/features/graph/view/constants/barWords';
import type { GraphModel } from '../../model/createGraphModel';
import type { RepositoryFacts } from '../../model/createRepositoryFacts';
import type { Speaker } from '#vscode/features/graph/view/types/speaker';
import { branchRows } from '../../model/branches/branchRows';
import { chosenBranches } from '../../model/branches/chosenBranches';
import { isChosen } from '../../model/branches/isChosen';
import { viewMenu } from '../../operations/menus/viewMenu';
import type { RowList } from '../createRowList';
import { createToolbar, type BarNeeds, type Toolbar } from '../createToolbar';
import { openBranchList, type BranchList } from '../openBranchList';
import type { Menus } from './createMenus';

/** What the bar tells of, and what its presses do. */
export interface GraphBarNeeds extends Pick<
  BarNeeds,
  'onFind' | 'onRefresh' | 'onUndo'
> {
  readonly facts: RepositoryFacts;
  readonly model: Pick<GraphModel, 'shown'>;
  readonly openMenu: Menus['openAt'];
  readonly say: Speaker['say'];
  /** Picks a row and brings it on the screen. */
  readonly onGo: (row: number) => void;
  readonly onColumns: (columns: GraphColumns) => void;
  /** @param ref - The branch that is checked out, by its full name. */
  readonly onOperation: (
    operation: Parameters<BarNeeds['onOperation']>[0],
    ref: string,
  ) => void;
}

/** The bar, joined to the repository. */
export interface GraphBar extends Pick<
  Toolbar,
  'root' | 'allowUndo' | 'tellFinding' | 'turn'
> {
  /** Shows what is known of the repository now, also in the list of branches. */
  show(): void;
  /** Has all that hides a commit taken away, for the button of the note that says so. */
  unfilter(act: Extract<NoteAct, { readonly kind: 'unfilter' }>): void;
  /** Closes the list of branches, as for another repository. */
  forget(): void;
}

/**
 * Creates it.
 * @param page - What the list of branches is put into.
 */
export function createBar(
  page: HTMLElement,
  { root: scroller }: Pick<RowList, 'root'>,
  needs: GraphBarNeeds,
): GraphBar {
  const { facts, model, onGo, openMenu, say } = needs;
  /** What the list shows; missing until the branches are known. */
  const choice = () => {
    const { branches: told, opened } = facts;
    return (
      told &&
      opened && { told, chosen: chosenBranches(opened.form.onlyBranches, told) }
    );
  };
  /** A local branch and those of the remotes that are one with it count as one, as in the list. */
  const picked = () => {
    const { chosen, told } = choice() ?? {};
    return told === undefined || chosen === undefined
      ? 0
      : branchRows(told).filter((row) => isChosen(row, chosen)).length;
  };
  /** Shows another form at once, and asks the host for its rows. A branch that is gone is let go of. */
  const changeForm = (change: Partial<GraphForm>) => {
    if (facts.opened !== undefined) {
      const { form: before } = facts.opened;
      const onlyBranches = [...(choice()?.chosen ?? before.onlyBranches)];
      const form = { ...before, onlyBranches, ...change };
      facts.choose({ form }, say({ kind: 'form', form }));
      show();
    }
  };
  let list: BranchList | undefined;
  /** What opened it last, and has the keys once it is closed. */
  let opener: HTMLElement | undefined;
  const openBranches = (button: HTMLElement) => {
    const first = choice();
    opener = button;
    if (list !== undefined) {
      list.close();
    } else if (first !== undefined) {
      list = openBranchList(page, button, first, {
        onChoose: (onlyBranches) => changeForm({ onlyBranches }),
        onClose: () => {
          list = undefined;
          button.focus();
        },
      });
    }
  };
  const toolbar = createToolbar({
    onRepository: (point) => {
      const { place: at, repositories = [] } = facts.opened ?? {};
      const items = repositories.map((label, place) => ({
        ...{ label, onPress: () => say({ kind: 'choose-repository', place }) },
        ...(place === at && { icon: 'check' as const }),
      }));
      openMenu(items, point);
    },
    onBranches: openBranches,
    onFilters: (filters) => {
      facts.choose({ filters }, say({ kind: 'filter', filters }));
      show();
    },
    onFind: needs.onFind,
    onOperation: (operation) => {
      const head = facts.refs?.refs.head;
      const name = head?.kind === 'branch' ? head.name : '';
      needs.onOperation(operation, `refs/heads/${name}`);
    },
    onRefresh: needs.onRefresh,
    onUndo: needs.onUndo,
    onMore: (point) => {
      if (facts.opened !== undefined) {
        const { columns: now, form: shown } = facts.opened;
        const items = viewMenu(now, shown, picked() > 0, {
          onForm: changeForm,
          onColumns: (columns) => {
            facts.keepColumns(columns);
            needs.onColumns(columns);
            say({ kind: 'columns', columns });
          },
        });
        openMenu(items, point);
      }
    },
    onHead: () => {
      const row = model.shown?.placed.headRow;
      if (row !== undefined) {
        onGo(row);
        scroller.focus();
      }
    },
  });
  const { allowUndo, root, tellFinding, turn } = toolbar;
  const show = () => {
    const { opened, refs } = facts;
    if (opened !== undefined) {
      const now = choice();
      const { filters, place: at = -1, repositories } = opened;
      toolbar.show({
        ...{ filters, picked: picked(), canPick: now !== undefined },
        canChoose: repositories.length > 1,
        repository:
          repositories[at] ??
          (opened.unfound
            ? BAR_WORDS.unknownRepository
            : BAR_WORDS.noRepository),
        ...(refs && { head: refs.refs.head }),
        ...(refs?.distance && { distance: refs.distance }),
        ...(refs?.goneUpstream && { goneUpstream: refs.goneUpstream }),
      });
      if (now !== undefined) {
        list?.show(now);
      }
    }
  };
  return {
    ...{ root, allowUndo, tellFinding, turn },
    unfilter: (act) => {
      if (facts.opened !== undefined) {
        facts.choose(unfiltered(facts.opened), say(act));
        show();
      }
    },
    forget: () => {
      list?.close();
      if (opener !== undefined && document.activeElement === opener) {
        // It is dimmed until the branches of the other repository are known, and would hand the keys to its neighbor.
        scroller.focus();
      }
    },
    show,
  };
}
