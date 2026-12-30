import * as vscode from 'vscode';
import { whereIsCommit } from '@plumbline/features/graph/data';
import type { Sha } from '@plumbline/tools/git';
import type { RepoChange, RepoWorktree } from '@plumbline/tools/repo';
import { FIRST_FORM } from '../../constants/choices';
import { HOST_REFUSAL } from '../../constants/refusals';
import type { GraphFilters, GraphForm } from '../../types/graphForm';
import type { HostDeps } from '../../types/hostDeps';
import type { HostMessage, HostRefusal } from '../../types/hostMessage';
import { createDetails } from '../details/createDetails';
import { createReading } from '../reading/createReading';
import { requestOf } from '../reading/requestOf';
import { createMenuPull } from '../pulls/createMenuPull';
import type { Runs } from '../runs/createRuns';
import { createSearch } from '../search/createSearch';
import { createGraphTexts } from '../texts/createGraphTexts';
import { answerBy, type Answers, type Asked } from './answerBy';
import type { Choices } from './createChoices';
import { createLine } from './createLine';
import { createSeeking } from './createSeeking';
import { leavesUnread } from './leavesUnread';
import { openPull } from './openPull';
import { shownRows, type ShownRows } from './shownRows';
import { tellNote } from './tellNote';
import { unfiltered } from './unfiltered';

/** One repository on the page. */
export interface OpenedGraph {
  form(): GraphForm;
  hear(message: Asked): void;
  /** Has the page go to a commit of this repository, or say why it cannot. */
  seek(commit: Sha): void;
  /** Tells everything again to a page that was made anew, but for what it had open. */
  tellAgain(): void;
  setVisible(isVisible: boolean): void;
  /** A file was saved, or the user came back to the window. */
  workChanged(): void;
  /** Ends all of it but a run. */
  dispose(): void;
}

/** The scheme of VS Code's own view of what is not committed. */
const SOURCE_CONTROL = 'workbench.view.scm';
/** Names the page to the tracer of pull requests. */
const VIEW = 'plumbline.graph';

/** Opens a repository: joins what reads it to what the page asks for. It reads nothing until the page is seen. */
export function createOpenedGraph(
  given: HostDeps,
  worktree: RepoWorktree,
  { choices, runs }: { readonly choices: Choices; readonly runs: Runs },
  tell: (message: HostMessage) => void,
): OpenedGraph {
  // What was on its way when the page went to another repository is about none that it shows.
  const line = createLine(tell);
  const { post } = line;
  const { commitPieces, pullRequests, runner } = given;
  const deps: HostDeps = {
    ...given,
    watch: (wt, on, onIndex) => {
      const hear = (change: RepoChange) => {
        commitPieces.forget(wt);
        if (change.refs || change.shallow || change.grafts) {
          void pullRequests.refsChanged(wt);
        }
        on(change);
      };
      return given.watch(wt, hear, onIndex);
    },
  };
  let form: GraphForm = FIRST_FORM;
  let filters: GraphFilters = choices.filters(worktree.commonDir);
  /** The graph that was read to its end, or is shown since git failed after it. */
  let whole: number | undefined;
  /** Has the texts of a graph read ahead once it is whole, and found again whatever is whole or has another name. */
  const postAndFollow = (message: HostMessage) => {
    if (message.kind === 'state') {
      const { graph, state } = message;
      whole = state.reading === 'reading' ? undefined : graph;
    }
    post(message);
    if (message.kind === 'state' && message.state.reading === 'whole') {
      const graph = reading.rows.shown();
      if (graph !== undefined) {
        texts.follow(graph);
      }
    }
    if (message.kind === 'state' || message.kind === 'refs') {
      search.changed();
    }
    if (message.kind === 'state') {
      seeking.told(message.state.reading);
    }
  };
  const reading = createReading(
    deps,
    worktree,
    requestOf(worktree, filters, form),
    (message) => postAndFollow(message),
    runs.gone(worktree),
  );
  const seeking = createSeeking({
    graph: reading.rows.shown,
    where: (commit, signal) => whereIsCommit(runner, worktree, commit, signal),
    isFiltered: () => {
      const now = { filters, form };
      return JSON.stringify(unfiltered(now)) !== JSON.stringify(now);
    },
    ...{ check: reading.check, nextNumber: given.nextNumber, post },
  });
  const told = () => {
    const { refs, remotes = [] } = reading.refs.told() ?? {};
    return {
      graph: reading.rows.shown(),
      refs: refs ?? { branches: [], remoteBranches: [], tags: [] },
      listed: reading.branches.told()?.branches ?? [],
      remotes,
    };
  };
  const texts = createGraphTexts(
    ...([deps, worktree, reading.rows.shown, post] as const),
  );
  const search = createSearch(
    texts.lines,
    () => {
      const { graph, refs } = told();
      return { refs, graph: graph?.count === whole ? graph : undefined };
    },
    post,
  );
  const menuPull = createMenuPull(pullRequests, worktree, VIEW, post);
  const details = createDetails(deps, worktree, post);
  const page = runs.open(worktree, told, (message) => {
    post(message);
    if (leavesUnread(message)) {
      reading.check();
    }
  });

  const done = (request: number) => post({ kind: 'done', request });
  const refuse = (request: number, reason: HostRefusal) =>
    post({ kind: 'refused', request, reason });
  /** Has something done with rows of the graph on the screen, or refuses when they are out of date. */
  const withRows = async (
    { graph, request }: { readonly graph: number; readonly request: number },
    rows: readonly number[],
    work: (found: ShownRows) => Promise<void> | void,
  ) => {
    const found = shownRows(reading.rows.shown(), graph, rows);
    await (typeof found === 'string' ? refuse(request, found) : work(found));
  };
  const read = () => reading.choose(requestOf(worktree, filters, form));
  /**
   * Tells the page what is chosen now.
   * @param request - What it answers, so that the page can pass it over when it has asked for something else since.
   */
  const tellChoices = (request: number) =>
    post({ kind: 'form', request, filters, form });
  const answers: Answers = {
    filter: ({ filters: next, request }) => {
      // Stored first: the page goes back to the filters before when it is refused.
      choices.keepFilters(worktree.commonDir, next);
      filters = next;
      done(request);
      tellChoices(request);
      read();
    },
    form: ({ form: next, request }) => {
      form = next;
      done(request);
      tellChoices(request);
      read();
    },
    columns: ({ columns, request }) => {
      choices.keepColumns(columns);
      done(request);
    },
    'files-view': async ({ isList, request }) => {
      await deps.keepFilesView(isList);
      done(request);
    },
    refresh: ({ request }) => {
      reading.refresh();
      done(request);
    },
    visible: (message) =>
      withRows(message, [message.first], ({ graph }) => {
        reading.rows.see(message.first, message.last);
        texts.show({ graph, first: message.first, last: message.last });
        done(message.request);
      }),
    select: (message) =>
      withRows(message, message.rows, ({ held }) => {
        reading.rows.select(held);
        done(message.request);
      }),
    details: (message) =>
      withRows(message, [message.row], ({ held }) =>
        held.forEach((row) => {
          reading.rows.open(row);
          details.open(message.request, {
            ...{ graph: message.graph, row: message.row, commit: row.commit },
          });
        }),
      ),
    compare: (message) =>
      withRows(message, message.rows, async ({ held: [left, right] }) => {
        const { graph, request, rows } = message;
        const [older, newer] = rows;
        if (left !== undefined && right !== undefined) {
          reading.rows.open();
          await details.compare(
            request,
            { graph, row: older, commit: left.commit },
            { graph, row: newer, commit: right.commit },
          );
        }
      }),
    file: details.file,
    'piece-act': details.act,
    'follow-pull': (message) =>
      withRows(message, [message.row], ({ held: [row] }) => {
        // The entry of a stash is no commit of a pull request.
        if (row === undefined || row.isStash) {
          refuse(message.request, HOST_REFUSAL.notShown);
        } else {
          menuPull.follow(message.request, row.commit);
        }
      }),
    'leave-pull': ({ request }) => {
      menuPull.leave();
      done(request);
    },
    'look-up-pull': ({ follow, request }) => {
      if (menuPull.lookUp(follow)) {
        done(request);
      } else {
        refuse(request, HOST_REFUSAL.notShown);
      }
    },
    'open-pull': (message) =>
      withRows(message, [message.row], async ({ held: [row] }) => {
        const { commit = '' } = row ?? {};
        const url = menuPull.urlOf(commit, message.number);
        if (url === undefined) {
          refuse(message.request, HOST_REFUSAL.notShown);
        } else {
          await openPull(pullRequests, worktree, commit, url);
          done(message.request);
        }
      }),
    search: (message) => search.ask(message.request, message.search),
    'open-source-control': async ({ request }) => {
      await vscode.commands.executeCommand(SOURCE_CONTROL);
      done(request);
    },
    notify: ({ buttons, output, request, text, tone }) => {
      done(request);
      const note = { request, tone, text, buttons, ...(output && { output }) };
      // It is not waited for: whoever waits would hold the graph until the user puts the note away.
      void tellNote(deps.window, note, line);
    },
    unfilter: ({ request, seek }) => {
      const commit = seeking.hidden(seek);
      if (commit === undefined) {
        refuse(request, HOST_REFUSAL.overtaken);
        return;
      }
      const next = unfiltered({ filters, form });
      choices.keepFilters(worktree.commonDir, next.filters);
      ({ filters, form } = next);
      done(request);
      tellChoices(request);
      read();
      seeking.begin(commit);
    },
    optimize: async ({ request }) => {
      if (await deps.optimize(worktree)) {
        done(request);
        reading.refresh();
      } else {
        refuse(request, HOST_REFUSAL.readFailed);
      }
    },
    preview: page.preview,
    run: page.run,
    cancel: page.about,
    'force-stop': page.about,
    'open-terminal': page.about,
  };
  return {
    form: () => form,
    hear: (message) =>
      void answerBy(answers, message, () =>
        refuse(message.request, HOST_REFUSAL.readFailed),
      ),
    seek: seeking.begin,
    tellAgain: () => {
      details.close();
      reading.rows.open();
      reading.tellAgain();
      texts.tellAgain();
      menuPull.leave();
      page.tellAgain();
      seeking.tellAgain();
    },
    setVisible: (isVisible) => {
      reading.setVisible(isVisible);
      seeking.setVisible(isVisible);
      texts.setVisible(isVisible);
      search.setVisible(isVisible);
      details.setVisible(isVisible);
      page.setVisible(isVisible);
      if (!isVisible) {
        menuPull.leave();
      }
    },
    workChanged: reading.workChanged,
    dispose: () => {
      line.end();
      [
        ...[seeking, reading, texts, search, menuPull],
        ...[{ dispose: details.close }, { dispose: page.close }],
      ].forEach((one) => one.dispose());
    },
  };
}
