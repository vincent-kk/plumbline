import type { CommitPlace } from '@plumbline/features/graph/data';
import type { Sha } from '@plumbline/tools/git';
import type { GraphState, HostMessage, SeekEnd } from '../../types/hostMessage';
import type { HeldGraph } from '../graph/createHeldGraph';

/** What a search for a commit stands on. */
export interface SeekingNeeds {
  /** The graph on the page. */
  readonly graph: () => Pick<HeldGraph, 'rowsOf'> | undefined;
  /** Finds out why the graph lacks a commit; nothing when git failed. */
  readonly where: (
    commit: Sha,
    signal: AbortSignal,
  ) => Promise<CommitPlace | undefined>;
  /** Whether the user chose something that can hide a commit of a branch. */
  readonly isFiltered: () => boolean;
  /** Reads the references again, since a commit can be newer than the graph. */
  readonly check: () => void;
  readonly nextNumber: () => number;
  readonly post: (message: HostMessage) => void;
}

/** Brings the page to a commit that another view named. */
export interface Seeking {
  /**
   * Has the page go to a commit, now or when its row comes; the one before is given up. A graph that could not be read is
   * read again first.
   */
  begin(commit: Sha): void;
  /** Hears how far the graph is read. */
  told(reading: GraphState['reading']): void;
  /** Gives the commit that the filters hid at the end of a search, unless another one began since. */
  hidden(seek: number): Sha | undefined;
  /** Nothing is asked of git while the page is not seen. */
  setVisible(isVisible: boolean): void;
  /** Tells a page that was made anew what is still looked for. */
  tellAgain(): void;
  dispose(): void;
}

/** A commit that is looked for. */
interface Sought {
  readonly seek: number;
  readonly commit: Sha;
  /** A branch has it, and the graph was read again since that is known. */
  isOnBranch: boolean;
}

/** Why a commit that no branch shows is not in the graph. */
const ENDS: Readonly<Record<Exclude<CommitPlace, 'on-branch'>, SeekEnd>> = {
  ...{ apart: 'apart', 'cut-off': 'cut-off', missing: 'missing' },
};

/**
 * Creates it, with nothing to look for. The page finds the row by itself as soon as it has it; this tells it what to look
 * for, and why it looks in vain once the graph was read to its end.
 */
export function createSeeking({
  check,
  graph,
  isFiltered,
  nextNumber,
  post,
  where,
}: SeekingNeeds): Seeking {
  let sought: Sought | undefined;
  let hidden: Sought | undefined;
  let reading: GraphState['reading'] = 'reading';
  let isVisible = false;
  let asking: AbortController | undefined;
  const rest = () => {
    asking?.abort();
    asking = undefined;
  };
  const end = (of: Sought, why: SeekEnd) => {
    sought = undefined;
    hidden = why === 'hidden' ? of : undefined;
    post({ kind: 'seek', seek: of.seek, commit: of.commit, why });
  };
  const look = async () => {
    const mine = sought;
    const isEarly = !isVisible || reading === 'reading' || asking !== undefined;
    if (mine === undefined || isEarly) {
      return;
    }
    if (graph()?.rowsOf([mine.commit]).has(mine.commit)) {
      sought = undefined;
    } else if (reading === 'failed') {
      end(mine, 'unread');
    } else if (mine.isOnBranch) {
      end(mine, isFiltered() ? 'hidden' : 'unread');
    } else {
      const own = new AbortController();
      asking = own;
      const place = await where(mine.commit, own.signal);
      if (own.signal.aborted) {
        return;
      }
      asking = undefined;
      if (place === 'on-branch') {
        mine.isOnBranch = true;
        check();
      } else {
        end(mine, place === undefined ? 'unread' : ENDS[place]);
      }
    }
  };
  const tell = ({ commit, seek }: Sought) =>
    post({ kind: 'seek', seek, commit });
  return {
    begin: (commit) => {
      rest();
      hidden = undefined;
      sought = { seek: nextNumber(), commit, isOnBranch: false };
      tell(sought);
      if (isVisible && reading === 'failed') {
        check();
      }
      void look();
    },
    told: (next) => {
      reading = next;
      if (next === 'reading') {
        // An answer that is on its way is of the graph before.
        rest();
      }
      void look();
    },
    hidden: (seek) => (hidden?.seek === seek ? hidden.commit : undefined),
    setVisible: (next) => {
      isVisible = next;
      if (next) {
        void look();
      } else {
        rest();
      }
    },
    tellAgain: () => {
      if (sought !== undefined) {
        tell(sought);
      }
    },
    dispose: () => {
      rest();
      [sought, hidden] = [undefined, undefined];
    },
  };
}
