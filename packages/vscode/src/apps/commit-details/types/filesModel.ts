import type {
  CommitFile,
  CommitFiles,
} from '@plumbline/core/tools/blame-engine/history';
import type { FileNode as FileNodeOf } from '#vscode/tools/page-kit';
import type { CommitSubject } from './subject';

/** What `Changed Files` shows. */
export type FilesModel =
  | {
      readonly kind: 'files';
      readonly subject: CommitSubject;
      readonly listed: CommitFiles;
    }
  /** The files of a commit could not be read. */
  | { readonly kind: 'unread'; readonly subject: CommitSubject }
  | { readonly kind: 'waiting' }
  /** There is no commit, for the reason the text gives. */
  | { readonly kind: 'note'; readonly text: string };

/** A row of the list. */
export type FileNode = FileNodeOf<CommitFile>;
