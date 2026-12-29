import type { FileList, HostMessage } from '#vscode/features/graph/host';
import { ACTS } from '#vscode/features/commit-details/piece';
import { BAR_WORDS } from '../../constants/barWords';
import type { MenuItem } from '../../types/menuItem';
import type { Speaker } from '../../types/speaker';
import { fileMenu } from '../operations/menus/fileMenu';
import { counted } from '../words/counted';
import { shortId } from '#vscode/tools/commit-facts';
import { element, icon, setLabel } from '#vscode/tools/page-kit/elements';
import { fitMessage } from './fitMessage';
import { keepFocus } from './keepFocus';
import { fileRows, type FileRowsNeeds } from './fileRows';
import type { Point } from '#vscode/features/graph/view/types/point';

/** One of two commits that are compared. */
export interface ComparedCommit {
  readonly id: string;
  /** Empty until it was read. */
  readonly subject: string;
}

/** What is told of the opened commit, or of two that are compared. */
export interface DetailsView {
  readonly root: HTMLElement;
  /** Empties it for a commit that is not told of yet. */
  clear(): void;
  show(told: Extract<HostMessage, { readonly kind: 'details' }>): void;
  /** Shows the files that differ between two commits, the older one first. */
  showCompared(
    told: Extract<HostMessage, { readonly kind: 'compared' }>,
    commits: readonly [ComparedCommit, ComparedCommit],
  ): void;
  /** Shows the files, which are read after the commit, or other ones for the same commit. */
  setFiles(told: Extract<HostMessage, { readonly kind: 'files' }>): void;
  /** Shows the same files again after `filesView` says something else. */
  viewChanged(): void;
  /** Shows another piece of `Commit Details` for the same commit. */
  setPiece(told: Extract<HostMessage, { readonly kind: 'piece' }>): void;
}

/** Opens a menu at a place, and calls back once it is gone. */
export type MenuOpener = (
  items: readonly MenuItem[],
  point: Point,
  onClose: () => void,
) => void;

/** What the details have the page do. */
export interface DetailsNeeds {
  readonly say: Speaker['say'];
  readonly openMenu: MenuOpener;
  /** How the files are shown now; missing before anything was told. */
  readonly filesView: () => FileRowsNeeds['view'] | undefined;
  /** Says shortly why nothing was done. */
  readonly hint: (text: string) => void;
}

/**
 * Creates the view, empty. What `Commit Details` shows comes as a piece of HTML that the host made with the gates of
 * `safe-text`; every other text is put in as a text.
 */
export function createDetailsView(
  { filesView, hint, openMenu, say }: DetailsNeeds,
  onClose: () => void,
): DetailsView {
  let details = 0;
  /** The files whose places the host knows by that number. */
  let present: FileList['files'] = [];
  /** What was told of the files; missing until they are read. */
  let known: { readonly listed: FileList | undefined } | undefined;
  /** The whole message of the commit that is told of is shown. */
  let isOpen = false;
  /** Folders whose files are hidden, of the commit that is told of. */
  const folded = new Set<string>();
  const piece = element('div', { class: 'piece' });
  const files = element('div', { class: 'files', role: 'group' });
  files.setAttribute('aria-label', BAR_WORDS.changedFiles);
  const close = element(
    'button',
    {
      class: 'close',
      title: BAR_WORDS.close,
      label: BAR_WORDS.close,
      onPress: onClose,
    },
    icon('close'),
  );
  const isList = () => filesView()?.isList ?? false;
  const arrange = element('button', {
    onPress: () => say({ kind: 'files-view', isList: !isList() }),
  });
  const root = element(
    'section',
    { class: 'details', label: BAR_WORDS.details },
    ...[piece, files],
    element('span', { class: 'side' }, close, arrange),
  );
  /** Draws the button that changes how files are shown, with the icon of what is shown now. */
  const drawArrange = () => {
    const title = isList() ? BAR_WORDS.viewAsTree : BAR_WORDS.viewAsList;
    arrange.replaceChildren(icon(isList() ? 'list-flat' : 'list-tree'));
    arrange.title = title;
    setLabel(arrange, title);
    arrange.hidden = present.length === 0;
  };
  /** Cuts the message to its room. Where the files stand below it, half of the height is left to them. */
  const fit = () => {
    const isAbove = files.offsetTop > piece.offsetTop;
    fitMessage(piece, isOpen, root.clientHeight / (isAbove ? 2 : 1));
  };
  piece.addEventListener('click', ({ target }) => {
    const pressed = target instanceof Element ? target : undefined;
    if (pressed?.closest('.more')) {
      isOpen = !isOpen;
      fit();
    }
    const button = pressed?.closest<HTMLElement>('[data-act]');
    const name = ACTS.find((one) => one === button?.dataset.act);
    if (name !== undefined) {
      const at = button?.dataset.at;
      say({
        ...{ kind: 'piece-act', details, name },
        ...(at !== undefined && { at: Number(at) }),
      });
    }
  });
  /** Changes what is told; the button that closes it is always left to take the focus. */
  const change = (work: () => void) =>
    keepFocus(root, work, () => close.focus());
  const fill = (html: string) => {
    const page = document.createElement('main');
    page.append(document.createRange().createContextualFragment(html));
    piece.replaceChildren(page);
    fit();
  };
  new ResizeObserver(() => change(fit)).observe(root);
  /** Finds the row of a file or a folder, which another list has made anew. */
  const fileAt = (path: string | undefined) =>
    [...files.querySelectorAll<HTMLElement>('[data-path]')].find(
      ({ dataset }) => dataset.path === path,
    );
  const list = (listed: FileList | undefined) => {
    const { files: all = [], parentIsMissing, total = 0 } = listed ?? {};
    present = all;
    known = { listed };
    drawArrange();
    const notes = [
      ...(listed === undefined ? [BAR_WORDS.filesUnread] : []),
      ...(parentIsMissing ? [BAR_WORDS.parentMissing] : []),
      ...(total > all.length
        ? [`${counted(total - all.length, 'more file')} not listed`]
        : []),
      ...(listed !== undefined && total === 0 ? [BAR_WORDS.noFiles] : []),
    ];
    const at = details;
    files.replaceChildren(
      ...fileRows(all, {
        view: filesView() ?? { isList: false, isCompact: true },
        folded,
        onFold: (folder) => {
          if (!folded.delete(folder)) {
            folded.add(folder);
          }
          relist(listed);
        },
        onPress: (file) => {
          const { path } = all[file] ?? {};
          say({ kind: 'file', details: at, file, path, act: 'open-change' });
        },
        onMenu: (file, made) => {
          const about = all[file];
          const { bottom: y, left: x } = made.getBoundingClientRect();
          if (about !== undefined) {
            const items = fileMenu(about, (act) => {
              // Another list may have come meanwhile, in which this file has another place.
              const now = present.findIndex(({ path }) => path === about.path);
              if (at === details && now >= 0) {
                say({
                  kind: 'file',
                  details,
                  file: now,
                  path: about.path,
                  act,
                });
              } else {
                hint(BAR_WORDS.fileGone);
              }
            });
            openMenu(items, { x, y }, () => {
              const row = made.isConnected ? made : fileAt(about.path);
              (row ?? close).focus();
            });
          }
        },
      }),
      ...notes.map((note) => element('p', { class: 'note' }, note)),
    );
  };
  /** Lists the files again, and leaves the keys on their row, whose place can be that of another one now. */
  const relist = (listed: FileList | undefined) => {
    const held = files.querySelector<HTMLElement>('[data-path]:focus')?.dataset;
    change(() => list(listed));
    fileAt(held?.path)?.focus();
  };
  /** Forgets the files of the commit before. */
  const forget = () => {
    [present, known] = [[], undefined];
    folded.clear();
    files.replaceChildren();
    drawArrange();
  };
  const toTop = () =>
    [root, piece, files].forEach((one) => (one.scrollTop = 0));
  return {
    root,
    clear: () =>
      change(() => {
        piece.replaceChildren();
        isOpen = false;
        forget();
      }),
    setPiece: ({ piece: html }) => change(() => fill(html)),
    show: ({ details: told, files: listed, piece: html }) =>
      change(() => {
        [details, isOpen] = [told, false];
        fill(html);
        // Those that are still read follow; until then nothing is said of them.
        forget();
        if (listed !== undefined) {
          list(listed);
        }
        toTop();
      }),
    setFiles: ({ files: listed }) => relist(listed),
    viewChanged: () => {
      drawArrange();
      if (known !== undefined) {
        relist(known.listed);
      }
    },
    showCompared: ({ details: told, files: listed }, commits) => {
      const [from, to] = commits.map(({ id, subject }) =>
        element(
          'p',
          { title: subject },
          element('b', {}, shortId(id)),
          ` ${subject}`,
        ),
      );
      change(() => {
        piece.replaceChildren(
          element(
            'main',
            { class: 'compared' },
            element('h2', {}, BAR_WORDS.compared),
            ...[from, to].flatMap((one) => one ?? []),
          ),
        );
        details = told;
        forget();
        list(listed);
        toTop();
      });
    },
  };
}
