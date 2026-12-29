import type { ToPage } from '#vscode/features/pull-request/host';
import { fileTree } from '#vscode/tools/page-kit';
import type { Listed } from '../../types/listed';
import type {
  BranchShown,
  Draft,
  FileRow,
  FilesView,
  ListShown,
  PullAbout,
  PullShown,
  SendEnd,
  Told,
  ToldOf,
} from '../../types/told';
import { listFolders } from './files/listFolders';
import { rememberLast } from './rememberLast';

type FilesTold = ToldOf<'files'>;

/** The pull request beside the list. */
export interface Previewed {
  readonly number: number;
  /** Missing while it is read, and when it could not be. */
  readonly about?: PullAbout;
  /** Why it could not be read. */
  readonly told?: Told;
}

/** What the page shows, as the host told it last, with what the user did since. It knows no element. */
export interface PageModel {
  /** Which step was told last; nothing before the first one. */
  readonly step: 'list' | 'pull' | undefined;
  readonly list: ListShown | undefined;
  readonly pull: PullShown | undefined;
  readonly view: FilesView;
  /** What is checked out in the worktree of the pull request; nothing before the host has told it. */
  readonly branch: BranchShown | undefined;
  readonly isSending: boolean;
  /** The message and the verdict of the review; nothing before the host has told them. */
  readonly draft: Draft | undefined;
  /**
   * Changes them.
   * @param turn - Of the draft for which the field or the button was drawn.
   * @returns Whether that is still the one that counts; nothing is changed when it is not.
   */
  write(turn: number, more: Partial<Omit<Draft, 'turn'>>): boolean;
  /** What became of the last press on `send`; nothing while the next one is on its way. */
  readonly ended: SendEnd | undefined;
  /** The form is opened: that all has arrived was read by now, and why something did not still counts. */
  beginForm(): void;
  /** The comparison in front. */
  readonly opened: { readonly of: string; readonly path?: string } | undefined;
  /** The id of the commit whose files are shown; empty for all changes. */
  readonly of: string;
  /** Hides files that were viewed; only for all changes, since GitHub knows of a file for these alone. */
  hidesViewed: boolean;
  take(message: ToPage): void;
  /** Shows a pull request beside the list, before the host answers; none with a new list. */
  preview(number: number | undefined): void;
  readonly previewed: Previewed | undefined;
  /** Shows the files of a commit, or of all changes. */
  pick(of: string): void;
  /** What was told of the files that are shown now; nothing until they are read. */
  readonly files: FilesTold | undefined;
  /** Those files without the hidden ones. */
  shown(): readonly FileRow[];
  /** The same by their folders, with what each folder tells of them, or one below the other as the user wants it. */
  listed(): readonly Listed[];
  /** Whether files can be marked as viewed here. */
  readonly hasBoxes: boolean;
  isRead(file: FileRow): boolean;
  /** Marks files before the host has written it down. */
  tick(paths: readonly string[], isViewed: boolean): void;
  open(path: string): void;
  /** Whether the comparison of a file is the one in front. */
  isOpened(path: string): boolean;
  commentsOn(path: string): number;
  /** What was not sent yet. */
  readonly unsent: {
    readonly files: number;
    readonly comments: number;
    readonly all: number;
  };
}

const numberOf = (preview: NonNullable<ListShown['preview']>) =>
  'loading' in preview ? preview.loading : preview.number;
const NO_FILES: readonly FileRow[] = [];
/** In the order of a dictionary, whatever the letters are. */
const { compare } = new Intl.Collator();
const isCommitOf = ({ commits }: PullShown, id: string) =>
  commits.some((one) => one.id === id);

/** Creates it, before anything was told. */
export function createPageModel(): PageModel {
  let step: PageModel['step'];
  let list: ListShown | undefined;
  let pull: PullShown | undefined;
  let view: FilesView = { isList: false, isCompact: true };
  let branch: BranchShown | undefined;
  let isSending = false;
  let ended: SendEnd | undefined;
  let draft: Draft | undefined;
  let opened: PageModel['opened'];
  let of = '';
  let hidesViewed = false;
  // By path, which can be a word that every plain object knows.
  let ticks: ReadonlyMap<string, boolean> = new Map();
  let comments: ReadonlyMap<string, number> = new Map();
  /** The one that was pressed and not answered yet: what comes until then is about another one. */
  let wanted: number | undefined;
  /** Another list was asked for, so that the one beside this list is none of it. */
  let isLeft = false;
  /** What was told of each commit of the pull request, so that a way back shows it at once. */
  const read = new Map<string, FilesTold>();

  const takePull = (next: PullShown) => {
    const isOther = pull?.about.id !== next.about.id;
    if (isOther) {
      read.clear();
      [opened, ended] = [undefined, undefined];
      [draft, branch] = [undefined, undefined];
      [ticks, comments, hidesViewed] = [new Map(), new Map(), false];
    }
    for (const id of read.keys()) {
      if (id !== '' && !isCommitOf(next, id)) {
        read.delete(id);
      }
    }
    if (isOther || step !== 'pull') {
      ({ of } = next);
    } else if (of !== '' && !isCommitOf(next, of)) {
      of = '';
    }
    [pull, step] = [next, 'pull'];
  };
  const isReadBy =
    (marks: typeof ticks) =>
    ({ path, viewed }: FileRow) =>
      marks.get(path) ?? viewed === 'viewed';
  const isRead = (file: FileRow) => isReadBy(ticks)(file);
  const hasBoxes = () =>
    of === '' && pull !== undefined && !pull.about.missing.includes('viewed');

  /** @param marks - The ticks by which viewed files are left out; none are while it is missing. */
  const withoutHidden = rememberLast(
    (told: FilesTold | undefined, marks?: typeof ticks) => {
      const places = new Set(told?.hidden);
      const isPutAway = marks ? isReadBy(marks) : () => false;
      return (told?.files ?? NO_FILES).filter(
        (file, at) => !places.has(at) && !isPutAway(file),
      );
    },
  );
  const shown = () =>
    withoutHidden(read.get(of), hidesViewed && hasBoxes() ? ticks : undefined);
  const treeOf = rememberLast((files: readonly FileRow[], how: FilesView) =>
    fileTree(
      files.toSorted((one, other) => compare(one.path, other.path)),
      how,
    ),
  );
  const listedOf = rememberLast(
    (
      all: readonly FileRow[],
      inSight: readonly FileRow[],
      how: FilesView,
      marks: typeof ticks,
    ) => {
      const seen = new Set(inSight);
      const hidden = all.filter((file) => !seen.has(file));
      return listFolders(treeOf(inSight, how), hidden, isReadBy(marks));
    },
  );

  return {
    get step() {
      return step;
    },
    get list() {
      return list;
    },
    get pull() {
      return pull;
    },
    get view() {
      return view;
    },
    get branch() {
      return branch;
    },
    get isSending() {
      return isSending;
    },
    get draft() {
      return draft;
    },
    write: (turn, more) => {
      if (draft?.turn !== turn) {
        return false;
      }
      draft = { ...draft, ...more };
      return true;
    },
    get ended() {
      return ended;
    },
    beginForm: () => {
      ended = ended?.told === undefined ? undefined : ended;
    },
    get opened() {
      return opened;
    },
    get of() {
      return of;
    },
    get hidesViewed() {
      return hidesViewed;
    },
    set hidesViewed(next) {
      hidesViewed = next;
    },
    take: (message) => {
      switch (message.kind) {
        case 'list':
          [list, step] = [message.list, 'list'];
          [opened, ended] = [undefined, undefined];
          read.clear();
          isLeft = false;
          if (list.preview && numberOf(list.preview) === wanted) {
            wanted = undefined;
          }
          break;
        case 'pull':
          takePull(message.pull);
          break;
        case 'files-view':
          view = message.filesView;
          break;
        case 'files':
          read.set(message.of, message);
          break;
        case 'opened':
          opened = message;
          break;
        case 'branch':
          branch = message;
          break;
        case 'unsent':
          ticks = new Map(Object.entries(message.ticks));
          comments = new Map(Object.entries(message.comments));
          break;
        case 'draft': {
          const { message: words, turn, verdict } = message;
          draft = { turn, verdict, message: words };
          break;
        }
        case 'sending':
          isSending = message.isOn;
          ended = isSending ? undefined : ended;
          break;
        case 'sent':
          [isSending, ended] = [false, message];
          break;
      }
    },
    preview: (number) => {
      wanted = number;
      isLeft = number === undefined;
    },
    get previewed() {
      const preview = isLeft ? undefined : list?.preview;
      const number = wanted ?? (preview && numberOf(preview));
      if (number === undefined) {
        return undefined;
      }
      if (
        preview === undefined ||
        'loading' in preview ||
        preview.number !== number
      ) {
        return { number };
      }
      return 'told' in preview
        ? { number, told: preview.told }
        : { number, about: preview };
    },
    pick: (next) => {
      of = next;
    },
    get files() {
      return read.get(of);
    },
    shown,
    listed: () =>
      listedOf(read.get(of)?.files ?? NO_FILES, shown(), view, ticks),
    get hasBoxes() {
      return hasBoxes();
    },
    isRead,
    tick: (paths, isViewed) => {
      const files = new Map(
        read.get('')?.files.map((file) => [file.path, file]),
      );
      const next = new Map(ticks);
      for (const path of paths) {
        const isKnown = (files.get(path)?.viewed === 'viewed') === isViewed;
        if (isKnown) {
          next.delete(path);
        } else {
          next.set(path, isViewed);
        }
      }
      ticks = next;
    },
    open: (path) => {
      opened = { of, path };
    },
    isOpened: (path) => opened?.of === of && opened.path === path,
    commentsOn: (path) => (of === '' ? (comments.get(path) ?? 0) : 0),
    get unsent() {
      const files = ticks.size;
      const said = [...comments.values()].reduce((sum, one) => sum + one, 0);
      return { files, comments: said, all: files + said };
    },
  };
}
