import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import type { CommitPieces } from '#vscode/features/commit-details';
import type { Span } from '#vscode/tools/revisions';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { HOST_REFUSAL } from '../../constants/refusals';
import type { HostDeps } from '../../types/hostDeps';
import type { HostMessage, HostRefusal } from '../../types/hostMessage';
import type { PageMessage } from '../../types/pageMessage';
import { FILE_ACTS } from './fileActs';
import { fileListOf } from './fileListOf';

type Of<K extends PageMessage['kind']> = Extract<
  PageMessage,
  { readonly kind: K }
>;
type OpenPiece = ReturnType<CommitPieces['open']>;

/** A commit by its row, as the page asked for it. */
export interface RowAt {
  readonly graph: number;
  readonly row: number;
  readonly commit: Sha;
}

/** What the page has open: one commit, or the difference of two. */
interface Opened {
  readonly number: number;
  span: Span;
  /** The files in the order in which they were told. */
  files: readonly CommitFile[];
  /** Has the commit followed again after the page was hidden. */
  readonly follow?: () => void;
  piece?: OpenPiece | undefined;
}

/** Tells the page of the commit that it opens, or of two that it compares. */
export interface Details {
  open(request: number, at: RowAt): void;
  /** @param older - What the files are compared with. */
  compare(request: number, older: RowAt, newer: RowAt): Promise<void>;
  file(message: Of<'file'>): Promise<void>;
  act(message: Of<'piece-act'>): Promise<void>;
  /** Follows nothing while the page is hidden, and goes on when it is seen again. */
  setVisible(isVisible: boolean): void;
  /** The page shows none of it any more. */
  close(): void;
}

/** Creates it. One thing is open at a time, and what belonged to another one is not told any more. */
export function createDetails(
  {
    compare,
    commitPieces,
    nextNumber,
  }: Pick<HostDeps, 'compare' | 'commitPieces' | 'nextNumber'>,
  worktree: RepoWorktree,
  post: (message: HostMessage) => void,
): Details {
  let opened: Opened | undefined;
  let comparing = new AbortController();
  const refuse = (request: number, reason: HostRefusal) =>
    post({ kind: 'refused', request, reason });
  /** Tells whether VS Code did it; it does not when git lacks a content. */
  const answer = (request: number, act: Promise<void>) =>
    act.then(
      () => post({ kind: 'done', request }),
      () => refuse(request, HOST_REFUSAL.readFailed),
    );
  const close = () => {
    comparing.abort();
    opened?.piece?.dispose();
    opened = undefined;
  };
  const open: Details['open'] = (request, { commit, graph, row }) => {
    close();
    const details = nextNumber();
    let told: string | undefined;
    /** The files as text to compare; nothing while the page waits for them. */
    let toldFiles: string | undefined;
    const follow = () => {
      mine.piece = commitPieces.open(worktree, commit, (piece) => {
        const { areFilesRead, files, html } = piece;
        const list = files && { files: fileListOf(files) };
        if (told === undefined) {
          const about = {
            kind: 'details',
            request,
            details,
            graph,
            row,
          } as const;
          post({ ...about, piece: html, ...list });
          toldFiles = list && JSON.stringify(list);
        } else if (told !== html) {
          post({ kind: 'piece', details, piece: html });
        }
        told = html;
        if (files !== undefined) {
          const { parent } = files;
          mine.files = files.files;
          mine.span = { head: commit, ...(parent && { base: parent }) };
        }
        const text = JSON.stringify(list ?? {});
        if (areFilesRead && text !== toldFiles) {
          toldFiles = text;
          post({ kind: 'files', details, ...list });
        }
      });
    };
    const mine: Opened = {
      ...{ number: details, span: { head: commit }, files: [], follow },
    };
    opened = mine;
    follow();
  };
  return {
    ...{ open, close },
    compare: async (request, older, newer) => {
      close();
      const { signal } = (comparing = new AbortController());
      const read = await compare(worktree, older.commit, newer.commit, signal);
      if (signal.aborted) {
        return;
      }
      if (!read.ok) {
        refuse(request, HOST_REFUSAL.readFailed);
        return;
      }
      const details = nextNumber();
      const files = read.value;
      const span = { base: older.commit, head: newer.commit };
      opened = { number: details, span, files };
      post({
        ...{ kind: 'compared', request, details, graph: newer.graph },
        rows: [older.row, newer.row],
        files: fileListOf({ files, total: files.length }),
      });
    },
    file: async ({ act, details, file: place, path, request }) => {
      const files = opened?.number === details ? opened.files : [];
      // The page may have another list than the last one, which is on its way.
      const isThere = files[place]?.path === path;
      const file = isThere
        ? files[place]
        : files.find((one) => one.path === path);
      if (opened === undefined || file === undefined) {
        refuse(request, HOST_REFUSAL.notShown);
        return;
      }
      await answer(request, FILE_ACTS[act](worktree, opened.span, file));
    },
    act: async ({ at, details, name, request }) => {
      const { piece, number } = opened ?? {};
      if (piece === undefined || number !== details) {
        refuse(request, HOST_REFUSAL.notShown);
        return;
      }
      await answer(request, piece.act(name, at));
    },
    setVisible: (isVisible) => {
      if (!isVisible) {
        opened?.piece?.dispose();
        if (opened !== undefined) {
          opened.piece = undefined;
        }
      } else if (opened?.piece === undefined) {
        opened?.follow?.();
      }
    },
  };
}
