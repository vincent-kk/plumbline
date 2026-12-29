import {
  PIECE_ROWS,
  ROWS_AROUND_HEAD,
} from '@plumbline/core/src/features/graph/data/constants/pieces';
import { ROW_FLAG } from '@plumbline/core/features/graph/data/constants/rowFlag';
import { chooseRefs } from '@plumbline/core/src/features/graph/data/lib/refs/chooseRefs';
import { createPieceBuilder } from '@plumbline/core/src/features/graph/data/lib/rows/createPieceBuilder';
import { firstSeenRows } from '@plumbline/core/src/features/graph/data/lib/rows/firstSeenRows';
import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type {
  GraphFilters,
  GraphForm,
  HostMessage,
  KnownPull,
  PageMessage,
} from '#vscode/features/graph/host';
import { LIMITS } from '#vscode/features/graph/host/constants/limits';
import { POLICY } from '#vscode/features/graph/host/constants/policy';
import { HOST_REFUSAL } from '#vscode/features/graph/host/constants/refusals';
import { unfiltered } from '#vscode/features/graph/host/lib/session/unfiltered';
import { textRuns } from '#vscode/features/graph/host/lib/texts/textRuns';
import type { MadeUpCommit, MadeUpRepository } from '../data/madeUpRepository';
import { ownCommits } from '../data/ownCommits';
import { pullsByCommit } from '../data/pullsByCommit';
import { reached } from '../data/reached';
import { withPlan } from '../data/withPlan';
import { withRefs } from '../data/withRefs';
import { withReload } from '../data/withReload';
import { askedOf, type Asked } from './asked';
import { answerOf, type Ending } from './endings';
import { findRows } from './findRows';
import { PREVIEWS } from './previews';
import { DRAWN, readDetails } from './readDetails';
import { refusalOf } from './refusalOf';

const FILTERS: GraphFilters = {
  ...{ hidesInactive: false, hidesLocal: false, hidesRemote: false },
  inactiveDays: 90,
};
const FORM: GraphForm = {
  ...{ order: 'date', firstParentOnly: false },
  ...{ hidesTags: false, hidesStashes: false },
  ...{ onlyBranches: [], hiddenRemotes: [] },
};

/** The id of a commit that no repository has. */
const NOWHERE = '0123456789'.repeat(4);

/** How the made-up host behaves in one scene. */
export interface HostChoice {
  readonly filters?: Partial<GraphFilters>;
  readonly form?: Partial<GraphForm>;
  /** How every operation ends; `runs` is one that goes on, `runs-locally` one that hears no cancel. */
  readonly ending?: Ending | 'runs' | 'runs-locally';
  /** The graph is another one by the time of the first press. */
  readonly isStale?: true;
  /** What is known of the pull request of every commit until it is looked up. */
  readonly pull?: KnownPull;
  /** Files whose text in an editor is not saved. */
  readonly unsaved?: readonly string[];
  /** The names of the other repositories of the window. */
  readonly others?: readonly string[];
  /** Details, comparisons, the pull request of a menu, a choice of what is shown, the end of a search and that of `Refresh` are told only when the check has them told. */
  readonly isSlow?: true;
  /** The rows of the first piece, after which the graph is shown; the very first one goes on to `HEAD`. */
  readonly firstRows?: number;
  /** The first reading goes on, so that nothing is known yet. */
  readonly isReading?: true;
}

/** What a page speaks with. */
export interface GraphHost {
  /** The messages of an operation have a type for each, which no made-up one can be shown to have. */
  answer(message: PageMessage): readonly object[];
  /**
   * What the product tells by itself: `reload -1 +2` when commits went from the present branch and came to it
   * in another program, `own` and `piece` when these come again, `picture` and `figure` when the author gets one of them, `opened` when another repository is shown
   * that has the same commits, `other run` when one that began elsewhere is refused; `answer` gives what
   * `isSlow` held back, and `refusal` refuses that, `branch +name` and `branch -name` that a branch came or went, with ` and ` between two at once, `origin/name parts` and `origin/name meets` that a branch of the remote moved to another commit
   * than the local one or to that, and `detached` that no branch is checked out, `pushed` that no commit is ahead any more, `fewer files`, `many files`, `no files` and `files of another` lists of files. `seek` goes to the commit with
   * the title after it: one that the filters hide, or `nothing`, which no clone has; `seek later` names one whose row never comes, and
   * `open at` with a title tells all of it anew for that commit, as for one of another repository.
   */
  tell(what: string): readonly object[];
}

const headOf = ({ refs: { head } }: MadeUpRepository) =>
  head.kind === 'unborn' ? '' : head.commit;

/** Answers what the page says, from a made-up repository, by the product's own rules. */
export function createGraphHost(
  first: MadeUpRepository,
  choice: HostChoice,
  nowSeconds: number,
): GraphHost {
  const { ending = 'done', others = [], ...given } = choice;
  const {
    firstRows = PIECE_ROWS,
    isReading,
    isSlow,
    isStale,
    unsaved,
  } = choice;
  let repository = first;
  const isShown = first.unfound !== 'this';
  /** Which repository of the window is shown; all of them have the same commits. */
  let place = 0;
  /** What is answered later. */
  let held: readonly object[] = [];
  /** The titles were read for a search. */
  let hasTitles = false;
  /** The commits whose texts the page has. */
  const texted = new Set<string>();
  /** What was told last, by its kind: the product tells it again only when it is another. */
  const lastTold = new Map<string, string>();
  /** What can be picked, as it was told last. */
  let toldOwn = '';
  /** What the rows on the page were chosen by. */
  let chosenBy = '';
  const changed = (message: HostMessage): readonly HostMessage[] => {
    const text = JSON.stringify(message);
    const isOther = lastTold.get(message.kind) !== text;
    lastTold.set(message.kind, text);
    return isOther ? [message] : [];
  };
  let filters = { ...FILTERS, ...given.filters };
  let form = { ...FORM, ...given.form };
  let filesView = { isList: false, isCompact: true };
  /** As it was before the last commits were made again. */
  let before: MadeUpRepository | undefined;
  let rows: readonly MadeUpCommit[] = [];
  let pulls: ReturnType<typeof pullsByCommit> = new Map();
  /** The commit whose menu is open. */
  let followed = '';
  let graph = 0;
  let count = 0;
  let previewed: Asked | undefined;
  /** The details that are open, by the number of what was told. */
  /** The commit that the filters hid at the end of the last search. */
  let hidden: { readonly seek: number; readonly commit: string } | undefined;
  let detailed:
    { readonly details: number; readonly found: MadeUpCommit } | undefined;
  /** Ends a run that goes on, and gives what is told then. */
  let stop = (): readonly object[] => [];

  /**
   * Gives the texts of the rows from one to before another as runs, but for those that the page has.
   * @param isKept - Whether the product notes that it told them; those with the first rows come again behind them.
   */
  const textsOf = (first: number, end: number, isKept = true) => {
    const texts = rows.slice(first, end).flatMap((one, at) => {
      if (texted.has(one.commit)) {
        return [];
      }
      if (isKept) {
        texted.add(one.commit);
      }
      const { at: authorTime, author, subject: title } = one;
      return [[first + at, { author, authorTime, title }] as const];
    });
    return textRuns(texts, POLICY.textsInPart);
  };
  /** @param first - The rows of the first piece. */
  const piecesOf = (first: number) => {
    const builder = createPieceBuilder();
    const pieces: ReturnType<typeof builder.take>[] = [];
    rows.forEach(({ commit, isCut, isStash, parents }) => {
      const flags =
        (parents.length > 1 ? ROW_FLAG.merge : 0) +
        (isStash ? ROW_FLAG.stash : 0) +
        (isCut ? ROW_FLAG.parentsMissing : 0);
      builder.add({ commit, parents, flags });
      if (builder.size() === (pieces.length === 0 ? first : PIECE_ROWS)) {
        pieces.push(builder.take());
      }
    });
    return [...pieces, builder.take()];
  };
  /** @param isAll - Whether the rows are told again although they are the same, as after a press of `Refresh`. */
  const read = (isAll = false): readonly HostMessage[] => {
    const { hidesInactive, hidesLocal, hidesRemote, inactiveDays } = filters;
    const { hiddenRemotes, hidesStashes, hidesTags, onlyBranches } = form;
    const refsChoice = {
      ...{ hidesLocalBranches: hidesLocal, hidesRemoteBranches: hidesRemote },
      ...{ hiddenRemotes, hidesStashes, hidesTags },
      ...(hidesInactive && { inactiveDays }),
      ...(onlyBranches.length > 0 && { onlyBranches }),
    };
    const chosen = chooseRefs(repository.refs, refsChoice, nowSeconds);
    const wanted = reached(repository.commits, chosen.starts);
    rows = repository.commits.filter(({ commit }) => wanted.has(commit));
    const starts = [...new Set(chosen.starts)].toSorted();
    const by = JSON.stringify([starts, form.order, form.firstParentOnly]);
    const isOther = isAll || by !== chosenBy;
    chosenBy = by;
    graph += isOther ? 1 : 0;
    // The product keeps the texts of a graph only for the commits that the next one has too.
    const gone = [...texted].filter((commit) => !wanted.has(commit));
    gone.forEach((commit) => texted.delete(commit));
    pulls = pullsByCommit(repository);
    const { changes, distance, goneUpstream, isUnindexed, refs } = repository;
    const remotes = [...new Set(refs.remoteBranches.map((one) => one.remote))];
    const head = rows.findIndex(({ commit }) => commit === headOf(repository));
    // A page that shows nothing yet is opened at `HEAD`.
    const isFirst = texted.size === 0;
    const reach = isFirst && head !== -1 ? head + ROWS_AROUND_HEAD : 0;
    const begun = Math.max(firstRows, reach);
    const [seenFirst, seenEnd] = firstSeenRows(head === -1 ? undefined : head);
    return [
      ...changed({
        ...{ kind: 'refs', refs: chosen.refs, missing: [], remotes },
        ...(distance && { distance }),
        ...(goneUpstream !== undefined && { goneUpstream }),
      }),
      ...changed({
        kind: 'branches',
        ...(refs.head.kind === 'branch' && {
          current: `refs/heads/${refs.head.name}`,
        }),
        branches: [...refs.branches, ...refs.remoteBranches].map((one) => ({
          ...{ ref: one.ref, name: one.name, commit: one.commit },
          ...('remote' in one && { remote: one.remote }),
          ...('upstream' in one &&
            one.upstream && { upstream: one.upstream.ref }),
          ...('otherWorktree' in one &&
            one.otherWorktree !== undefined && {
              otherWorktree: one.otherWorktree,
            }),
        })),
      }),
      ...changed({ kind: 'changes', changes }),
      // As the product does: what can be picked among the rows so far when it is another, and the graph is shown after the first.
      ...(isOther ? piecesOf(begun) : []).flatMap(
        (piece, at): HostMessage[] => [
          {
            ...{ kind: 'rows', graph, piece },
            ...(isFirst &&
              at === 0 && {
                texts: textsOf(seenFirst, Math.min(begun, seenEnd), false),
              }),
          },
          ...ownIfOther(at === 0 ? begun : rows.length, at === 0),
          ...(at === 0 ? [{ kind: 'place', graph } as const] : []),
        ],
      ),
      ...(isOther ? [] : ownIfOther()),
      {
        ...{ kind: 'state', graph },
        state: {
          ...{ reading: 'whole', rows: rows.length },
          ...(isUnindexed && { isUnindexed }),
        },
      },
      ...(isOther ? textsOf(0, POLICY.textsFirst) : []).map(
        (run) => ({ kind: 'texts', graph, ...run }) as const,
      ),
    ];
  };
  /** @param read - How many rows were told by now. */
  const own = (read = rows.length) => {
    const at = new Map(
      rows.slice(0, read).map(({ commit }, row) => [commit, row]),
    );
    const chain = ownCommits(repository).map(({ commit }) => at.get(commit));
    // Nothing can be picked below a commit that is not in the graph.
    const end = [...chain, undefined].indexOf(undefined);
    const mine = chain.slice(0, end).flatMap((row) => row ?? []);
    return { kind: 'own', graph, rows: mine } as const;
  };
  /** @param isNew - Whether it is another graph, of which a page takes for granted that nothing can be picked. */
  const ownIfOther = (read?: number, isNew = false): readonly HostMessage[] => {
    const message = own(read);
    const text = message.rows.join();
    const isOther = text !== (isNew ? '' : toldOwn);
    toldOwn = text;
    return isOther ? [message] : [];
  };
  const opened = (): HostMessage => ({
    ...{ kind: 'opened', token: 'preview', filters, form },
    ...(isShown && { place }),
    repositories: isShown ? [repository.name, ...others] : [],
    ...(repository.unfound && { unfound: 'killed' }),
    limits: LIMITS,
    columns: { date: true, author: true, commit: true },
    filesView,
  });
  /** Tells everything to a page that knows nothing. */
  const open = (): readonly HostMessage[] => {
    lastTold.clear();
    texted.clear();
    return [
      opened(),
      ...(isReading || !isShown
        ? []
        : [...changed({ kind: 'undo' }), ...read(true)]),
    ];
  };
  /** Has the page go to a commit, or says why it cannot. */
  const seekCommit = (commit: string): readonly HostMessage[] => {
    count += 1;
    const seek = { kind: 'seek', seek: count, commit } as const;
    const isIn = (all: readonly MadeUpCommit[]) =>
      all.some((one) => one.commit === commit);
    const isHidden = !isIn(rows) && isIn(repository.commits);
    hidden = isHidden ? seek : undefined;
    return isIn(rows)
      ? [seek]
      : [seek, { ...seek, why: isHidden ? 'hidden' : 'missing' }];
  };
  const tell = (what: string): readonly object[] => {
    if (what === 'seek later') {
      return [{ kind: 'seek', seek: count, commit: NOWHERE }];
    }
    const [, way, title] = /^(seek|open at) (.+)$/.exec(what) ?? [];
    if (way !== undefined) {
      const isNew = way === 'open at';
      const told = isNew ? open() : [];
      const found = repository.commits.find(({ subject }) => subject === title);
      return [...told, ...seekCommit(found?.commit ?? NOWHERE)];
    }
    const [, gone = 0, come = 0] =
      /^reload(?: -(\d+))?(?: \+(\d+))?$/.exec(what) ?? [];
    if (what.startsWith('reload')) {
      repository = withReload(repository, Number(gone), Number(come));
      return read();
    }
    if (what === 'detached') {
      const { refs } = repository;
      const head = { kind: 'detached', commit: headOf(repository) } as const;
      repository = { ...repository, refs: { ...refs, head } };
      return read();
    }
    const [, changes] = /^branch ([+-].+)$/.exec(what) ?? [];
    if (changes !== undefined) {
      const { refs } = repository;
      let { branches } = refs;
      for (const change of changes.split(' and ')) {
        const name = change.slice(1);
        const ref = `refs/heads/${name}`;
        const commit = headOf(repository);
        const added = { ref, name, commit, committedAt: nowSeconds };
        branches = [
          ...(change.startsWith('+') ? [added] : []),
          ...branches.filter((one) => one.ref !== ref),
        ];
      }
      repository = { ...repository, refs: { ...refs, branches } };
      return read();
    }
    const [, moved, way2] = /^origin\/(.+) (parts|meets)$/.exec(what) ?? [];
    if (moved !== undefined) {
      const { refs } = repository;
      const local = refs.branches.find(({ name }) => name === moved);
      const commit =
        way2 === 'meets' ? (local?.commit ?? '') : headOf(repository);
      const remoteBranches = refs.remoteBranches.map((one) =>
        one.name === moved ? { ...one, commit } : one,
      );
      repository = { ...repository, refs: { ...refs, remoteBranches } };
      return read();
    }
    if (what === 'pushed') {
      repository = { ...repository, distance: { ahead: 0, behind: 0 } };
      return read();
    }
    if (what === 'answer') {
      const answers = held;
      held = [];
      hasTitles = true;
      return answers;
    }
    if (what === 'refusal') {
      const refused = held.flatMap((one) =>
        'kind' in one && one.kind === 'done'
          ? [{ ...one, kind: 'refused', reason: HOST_REFUSAL.readFailed }]
          : [],
      );
      held = [];
      return refused;
    }
    if (what.endsWith('files') || what === 'files of another') {
      const { details = 0, found } = detailed ?? {};
      const { files } = found
        ? readDetails(undefined, found, nowSeconds)
        : { files: undefined };
      if (what === 'files of another') {
        return [
          { kind: 'files', details: details - 1, ...(files && { files }) },
        ];
      }
      const [first] = files?.files ?? [];
      const lists: Readonly<Record<string, readonly object[]>> = {
        'no files': [],
        'fewer files': files?.files.slice(1) ?? [],
        // None is in a folder, so that a file and no name of a folder is the first.
        'many files': Array.from({ length: 30 }, (_, at) => ({
          ...first,
          path: `file-${at}.txt`,
        })),
      };
      const all = lists[what] ?? [];
      return [
        { kind: 'files', details, files: { files: all, total: all.length } },
      ];
    }
    if (what === 'other run') {
      const { facts, input } = PREVIEWS.fetch(
        { operation: 'fetch', commit: '' },
        repository,
      );
      const about = {
        run: count + 90,
        preview: count + 90,
        operation: 'fetch',
      };
      const answer = { kind: 'refused', reason: 'busy' };
      return [{ kind: 'run-ended', ...about, input, facts, answer }];
    }
    if (what in DRAWN && detailed !== undefined) {
      const { details, found } = detailed;
      const { piece } = readDetails(
        ...([pulls.get(found.commit), found, nowSeconds] as const),
        DRAWN[what as keyof typeof DRAWN],
      );
      return [{ kind: 'piece', details, piece }];
    }
    if (what === 'piece' && detailed !== undefined) {
      const { details, found } = detailed;
      const { piece } = readDetails(pulls.get(found.commit), found, nowSeconds);
      return [{ kind: 'piece', details, piece }];
    }
    return what === 'opened' ? open() : [own()];
  };
  const visible = (from: number, last: number): readonly HostMessage[] => {
    const begin = Math.max(0, from - LIMITS.textMargin);
    return textsOf(begin, last + 1 + LIMITS.textMargin).map(
      (run) => ({ kind: 'texts', graph, ...run }) as const,
    );
  };
  /** Tells of the pull request of the commit whose menu is open, as GitHub does. */
  const pullTold = (request: number): HostMessage => {
    const { number } = pulls.get(followed) ?? {};
    const pull: KnownPull =
      number === undefined ? { kind: 'none' } : { kind: 'number', number };
    return { kind: 'pull-request', request, pull };
  };
  const preview = <N extends OperationName>(
    operation: N,
    asked: Asked,
    request: number,
  ) => {
    const { facts, input } = PREVIEWS[operation](asked, repository);
    previewed = asked;
    count += 1;
    return {
      ...{ kind: 'preview', request, operation, input, preview: count, facts },
      ...(unsaved && { unsaved }),
    };
  };
  const run = <N extends OperationName>(operation: N): readonly object[] => {
    const asked = previewed ?? { operation, commit: '' };
    const { facts, input } = PREVIEWS[operation](asked, repository);
    const id = { run: count, preview: count, operation, input };
    const canCancel = ending === 'runs';
    const step = canCancel
      ? { name: 'remote', kind: 'network' }
      : { name: 'local', kind: 'local' };
    const begun = {
      ...{ ...id, kind: 'step', step, canCancel, canForceStop: !canCancel },
    };
    if (ending === 'runs' || ending === 'runs-locally') {
      const how = canCancel ? 'cancelled' : 'forced';
      const answer = answerOf(operation, how);
      stop = () => {
        // A hook that is stopped comes after the switch.
        if (!canCancel && previewed !== undefined) {
          repository = withRefs(repository, previewed);
        }
        return [{ ...id, kind: 'run-ended', facts, answer }, ...read()];
      };
      return [begun];
    }
    const answer = answerOf(operation, ending);
    const isDone = answer.kind === 'done';
    if (operation === 'undo-rewrite') {
      repository = before ?? repository;
    } else if (isDone && previewed?.plan !== undefined) {
      before = repository;
      repository = withPlan(repository, previewed.plan, previewed.text);
    } else if (isDone && previewed !== undefined) {
      repository = withRefs(repository, previewed);
    }
    const { gone }: Operations['fetch']['done'] = isDone ? answer.done : {};
    if (gone !== undefined) {
      const { distance: _, ...rest } = repository;
      repository = { ...rest, goneUpstream: gone.ref };
    }
    const isRewrite = previewed?.plan !== undefined && isDone;
    return [
      begun,
      // The product tells the end before it has read what the run changed.
      {
        ...{ ...id, kind: 'run-ended', facts },
        // The outcome and `undo` tell of the same commit, as those of the product do.
        answer:
          isRewrite && 'done' in answer
            ? { ...answer, done: { ...answer.done, after: headOf(repository) } }
            : answer,
      },
      ...read(),
      ...changed({
        kind: 'undo',
        ...(isRewrite && { of: 'join', commit: headOf(repository) }),
      }),
    ];
  };
  const answerNow = (message: PageMessage): readonly object[] => {
    if (message.kind === 'ready') {
      return open();
    }
    const done = { kind: 'done', request: message.request } as const;
    switch (message.kind) {
      case 'choose-repository':
        ({ place } = message);
        return open();
      case 'filter':
        ({ filters } = message);
        return [done, { ...done, kind: 'form', filters, form }, ...read()];
      case 'form':
        ({ form } = message);
        return [done, { ...done, kind: 'form', filters, form }, ...read()];
      case 'files-view':
        filesView = { ...filesView, isList: message.isList };
        return [done, { kind: 'files-view', filesView } satisfies HostMessage];
      case 'unfilter': {
        const { request, seek } = message;
        if (seek !== hidden?.seek) {
          const reason = HOST_REFUSAL.overtaken;
          return [{ kind: 'refused', request, reason } satisfies HostMessage];
        }
        ({ filters, form } = unfiltered({ filters, form }));
        return [
          ...[
            done,
            { ...done, kind: 'form', filters, form } satisfies HostMessage,
          ],
          ...read(),
          ...seekCommit(hidden.commit),
        ];
      }
      case 'refresh':
        if (isSlow) {
          const state = { reading: 'reading', rows: rows.length } as const;
          held = read(true);
          return [done, { kind: 'state', graph, state } satisfies HostMessage];
        }
        return [done, ...read(true)];
      case 'optimize':
        return [done, ...read(true)];
      case 'visible':
        return [...visible(message.first, message.last), done];
      case 'details': {
        const { request, row } = message;
        if (message.graph !== graph) {
          return [{ kind: 'refused', request, reason: 'stale-graph' }];
        }
        const found = rows[row];
        if (found === undefined) {
          return [];
        }
        detailed = { details: request, found };
        const { files, piece } = readDetails(
          pulls.get(found.commit),
          found,
          nowSeconds,
        );
        // The files of a large commit take longer, so that they come by themselves.
        return [
          { kind: 'details', request, details: request, graph, row, piece },
          { kind: 'files', details: request, ...(files && { files }) },
        ] satisfies HostMessage[];
      }
      case 'follow-pull': {
        const { request, row } = message;
        if (message.graph !== graph) {
          return [{ kind: 'refused', request, reason: 'stale-graph' }];
        }
        followed = rows[row]?.commit ?? '';
        const told = pullTold(request);
        return [choice.pull ? { ...told, pull: choice.pull } : told];
      }
      case 'look-up-pull':
        return [
          done,
          ...(choice.pull === undefined ? [] : [pullTold(message.follow)]),
        ];
      case 'compare': {
        const { request, rows: compared } = message;
        const found = rows[compared[1]];
        return found === undefined
          ? []
          : [
              {
                ...{ kind: 'compared', request, details: request, graph },
                rows: compared,
                files: readDetails(undefined, found, nowSeconds).files ?? {
                  ...{ files: [], total: 0 },
                },
              } satisfies HostMessage,
            ];
      }
      case 'search': {
        const { request, search } = message;
        const found = findRows(rows, repository, search);
        const state = found ? 'done' : 'bad-pattern';
        const all = Uint32Array.from(found ?? []);
        return [
          {
            kind: 'found',
            request,
            graph,
            state,
            rows: all,
          } satisfies HostMessage,
        ];
      }
      case 'preview': {
        const { input, operation, request } = message;
        const asked = askedOf(operation, input, rows, repository);
        if (isStale) {
          const reason = 'stale-graph';
          return [{ kind: 'refused', request, reason } satisfies HostMessage];
        }
        const refusal = refusalOf(operation, asked, repository);
        if (refusal !== undefined) {
          const told = PREVIEWS[operation](asked, repository).input;
          const about = { operation, input: told };
          return [{ kind: 'preview', request, ...about, refusal }];
        }
        return [preview(operation, asked, request)];
      }
      case 'run': {
        const { operation } = message;
        return [done, ...run(operation)];
      }
      case 'cancel':
      case 'force-stop':
        return [done, ...stop()];
      default:
        // VS Code does the rest, and nothing else is told.
        return [done];
    }
  };
  return {
    answer: (message) => {
      const answers = answerNow(message);
      const { kind } = message;
      const isSearch = kind === 'search';
      if (isSlow && ['form', 'filter', 'unfilter'].includes(kind)) {
        held = [...held, ...answers];
        return [];
      }
      const isFollowing = kind === 'follow-pull';
      if (
        !isSlow ||
        !(isSearch || isFollowing || kind === 'details' || kind === 'compare')
      ) {
        return answers;
      }
      held = answers;
      if (isFollowing) {
        return answers.map((one) => ({ ...one, pull: { kind: 'waiting' } }));
      }
      // Every search says so until they are read.
      return isSearch && !hasTitles
        ? answers.map((one) => ({ ...one, ...{ state: 'reading', rows: [] } }))
        : [];
    },
    tell,
  };
}
