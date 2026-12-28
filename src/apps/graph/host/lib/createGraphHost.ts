import { createHash, randomUUID } from 'node:crypto';
import type { Sha } from '@tools/git';
import type { RepoWorktree } from '@tools/repo';
import { FIRST_FORM } from '../constants/choices';
import { LIMITS } from '../constants/limits';
import { HOST_REFUSAL } from '../constants/refusals';
import type { FoundWorktrees, HostDeps } from '../types/hostDeps';
import type { HostMessage } from '../types/hostMessage';
import { readPageMessage } from './messages/readPageMessage';
import { createRuns } from './runs/createRuns';
import { createChoices } from './session/createChoices';
import { createLine } from './session/createLine';
import {
  createOpenedGraph,
  type OpenedGraph,
} from './session/createOpenedGraph';
import { tellNote } from './session/tellNote';

/** What stands behind the page of the graph. */
export interface GraphHost {
  /** Hears what the page posted, whatever it is. */
  hear(value: unknown): void;
  /** Says whether the page is seen. A page that is not hears nothing, and is told afterwards. */
  setVisible(isVisible: boolean): void;
  /**
   * Has the page go to a commit, of another repository too. It is remembered until the page can hear, so a tab that is
   * opened for it begins there.
   */
  seek(worktree: RepoWorktree, commit: Sha): void;
  /** Takes the `key` of the repository that a page showed which VS Code brings back. */
  remember(key: string): void;
  /** Tells the page that `filesView` says something else. */
  filesViewChanged(): void;
  /** Call it when a file was saved, and when the user comes back to the window. */
  workChanged(): void;
  /** How many operations go on, also of repositories that the page does not show. */
  runs(): number;
  /** Resolves when those have ended. */
  rest(): Promise<void>;
  /** The page is closed. An operation goes on. */
  close(): void;
}

/** Names a repository to a page without its path. */
const keyOf = ({ gitDir }: RepoWorktree) =>
  createHash('sha256').update(gitDir).digest('hex');

/** Differs when others were found, or for another reason not all. */
const textOf = ({ error, worktrees }: FoundWorktrees) =>
  [error, ...worktrees.map(keyOf)].join();

const nameOf = ({ root }: RepoWorktree) => root.split(/[\\/]/).at(-1) ?? root;

/** What the page hears while it is hidden: how what it began goes on, which can need the user. */
const OF_OPERATIONS: readonly HostMessage['kind'][] = [
  ...(['preview', 'step', 'run-ended', 'note-act'] as const),
  ...(['done', 'refused'] as const),
];

/** Creates it, one for the window: operations and their answers outlive a page. */
export function createGraphHost(
  deps: HostDeps,
  post: (message: HostMessage) => void,
): GraphHost {
  const choices = createChoices(deps.store);
  const runs = createRuns(deps);
  let isVisible = false;
  let token: string | undefined;
  /** The repositories as the page was told them last. */
  let listed: FoundWorktrees = { worktrees: [] };
  let opened:
    | { readonly worktree: RepoWorktree; readonly graph: OpenedGraph }
    | undefined;
  /** What the page did not hear while it was hidden. */
  let missed: HostMessage[] = [];
  /** The repository that the page showed before the window was closed. */
  let lastKey: string | undefined;
  const shownKey = () => opened && keyOf(opened.worktree);
  /** That is the one to begin with as long as none was opened, as when git could not tell of any. */
  const lastWanted = () => (opened === undefined ? lastKey : undefined);
  /** Counts the openings; one that another overtook opens nothing. */
  let turn = 0;
  /** The opening that ended last. */
  let settled = 0;
  /** Whether the page still has to be told all, which an opening that is overtaken leaves to the next one. */
  let isDue = false;
  /** The commit that is gone to once its repository is open. */
  let target: { readonly key: string; readonly commit: Sha } | undefined;

  const tell = (message: HostMessage) => {
    if (isVisible || OF_OPERATIONS.includes(message.kind)) {
      post(message);
    } else {
      missed.push(message);
    }
  };
  const close = () => {
    opened?.graph.dispose();
    opened = undefined;
  };
  /** Goes to the commit that was asked for before the opening, or says that its repository is not here. */
  const goToTarget = () => {
    if (target === undefined) {
      return;
    }
    const { commit, key } = target;
    target = undefined;
    if (key === shownKey()) {
      opened?.graph.seek(commit);
      return;
    }
    const seek = deps.nextNumber();
    tell({ kind: 'seek', seek, commit });
    tell({ kind: 'seek', seek, commit, why: 'no-repository' });
  };
  /**
   * Opens the first of these repositories that the window has, else its first one. A page that shows it already keeps
   * what it shows, unless it still has to be told all.
   */
  const openOne = async (...keys: readonly (string | undefined)[]) => {
    const mine = (turn += 1);
    const found = await deps.repositories();
    if (mine !== turn) {
      return;
    }
    const { worktrees: all, error: unfound } = found;
    const wanted = keys.map((key) => all.find((wt) => keyOf(wt) === key));
    const [worktree = all[0]] = wanted.filter((one) => one !== undefined);
    const isSame =
      worktree !== undefined && opened?.worktree.gitDir === worktree.gitDir;
    if (!isDue && isSame) {
      settled = mine;
      goToTarget();
      return;
    }
    listed = found;
    isDue = false;
    if (!isSame) {
      close();
    }
    token = randomUUID();
    const place = all.findIndex((one) => one === worktree);
    tell({
      ...{ kind: 'opened', token, limits: LIMITS },
      repositories: all.map(nameOf),
      ...(worktree && { place, key: keyOf(worktree) }),
      ...(unfound && { unfound }),
      filters: choices.filters(worktree?.commonDir ?? ''),
      form: isSame ? (opened?.graph.form() ?? FIRST_FORM) : FIRST_FORM,
      columns: choices.columns(),
      filesView: deps.filesView(),
      looksUpPulls: deps.pullRequests.mayLookUp(),
    });
    if (isSame) {
      opened?.graph.tellAgain();
    } else if (worktree !== undefined) {
      const graph = createOpenedGraph(
        ...([deps, worktree, { choices, runs }, tell] as const),
      );
      opened = { worktree, graph };
      graph.setVisible(isVisible);
      graph.tellAgain();
    }
    settled = mine;
    goToTarget();
  };
  /** Opens one as `openOne` does, and tells the page all of it. */
  const open: typeof openOne = (...keys) => {
    isDue = true;
    return openOne(...keys);
  };
  /** Tells of repositories that came or went since the page was told of them. */
  const lookForOthers = async () => {
    const mine = turn;
    const found = await deps.repositories();
    if (mine !== turn || textOf(found) === textOf(listed)) {
      return;
    }
    const { worktrees: all, error: unfound } = found;
    const place = all.findIndex((one) => keyOf(one) === shownKey());
    if (place === -1) {
      await open(target?.key, lastWanted());
      return;
    }
    listed = found;
    const repositories = all.map(nameOf);
    tell({
      ...{ kind: 'repositories', repositories, place },
      ...(unfound && { unfound }),
    });
  };
  return {
    hear: (value) => {
      const message = readPageMessage(value);
      if (message === undefined) {
        return;
      }
      if (message.kind === 'ready') {
        void open(target?.key, shownKey(), lastKey);
      } else if (message.token !== token) {
        return;
      } else if (message.kind === 'choose-repository') {
        const chosen = listed.worktrees[message.place];
        const { request } = message;
        if (chosen === undefined) {
          tell({ kind: 'refused', request, reason: HOST_REFUSAL.notShown });
        } else {
          target = undefined;
          // It can be gone from the disk by now.
          void open(keyOf(chosen), shownKey());
        }
      } else if (opened === undefined && message.kind === 'refresh') {
        // One can be known by now.
        void open(target?.key, lastKey);
      } else if (opened === undefined && message.kind === 'notify') {
        const { buttons, output, request, text, tone } = message;
        tell({ kind: 'done', request });
        const note = {
          ...{ request, tone, text, buttons },
          ...(output && { output }),
        };
        void tellNote(deps.window, note, createLine(tell));
      } else if (opened === undefined) {
        const { request } = message;
        tell({ kind: 'refused', request, reason: HOST_REFUSAL.notShown });
      } else {
        opened.graph.hear(message);
        if (message.kind === 'refresh') {
          void lookForOthers();
        }
      }
    },
    setVisible: (next) => {
      isVisible = next;
      if (next) {
        missed.splice(0).forEach(post);
      }
      opened?.graph.setVisible(next);
      if (next && token !== undefined && opened === undefined) {
        void open(target?.key, lastKey);
      }
    },
    seek: (worktree, commit) => {
      target = { key: keyOf(worktree), commit };
      if (token === undefined) {
        return;
      }
      if (target.key === shownKey() && settled === turn) {
        goToTarget();
      } else {
        void openOne(target.key, shownKey());
      }
    },
    remember: (key) => (lastKey = key),
    filesViewChanged: () => {
      if (token !== undefined) {
        tell({ kind: 'files-view', filesView: deps.filesView() });
      }
    },
    workChanged: () => {
      opened?.graph.workChanged();
      const isLacking = opened === undefined || listed.error !== undefined;
      if (isVisible && token !== undefined && isLacking) {
        void lookForOthers();
      }
    },
    ...{ runs: runs.count, rest: runs.rest },
    close: () => {
      turn += 1;
      token = undefined;
      // A tab that is opened later is not the one that came back.
      [lastKey, target] = [undefined, undefined];
      missed = [];
      isVisible = false;
      close();
    },
  };
}
