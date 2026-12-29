import type { Sha } from '@plumbline/core/tools/git';

/** Where a file is found: by its name on the disk, or in a worktree that is known. */
export type FilePlace =
  | { readonly fsPath: string }
  | { readonly gitDir: string; readonly path: Uint8Array };

/** A document that shows a file as git has it, and not the file on the disk. */
export type VersionSource =
  | {
      /** The file as a commit has it, which never changes. */
      readonly shows: 'commit';
      readonly place: FilePlace;
      /** Missing for the `HEAD` of the moment at which it is read. */
      readonly commit?: Sha;
    }
  /** The file as it is staged. */
  | { readonly shows: 'index'; readonly place: FilePlace };

/** What a document shows. */
export type DocumentSource = { readonly shows: 'file' } | VersionSource;
