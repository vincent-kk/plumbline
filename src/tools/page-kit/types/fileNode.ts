/** How every list of changed files is drawn. */
export interface FilesView {
  /** One below the other, and not by folder. */
  readonly isList: boolean;
  /** Folders that hold nothing but one folder share its row, as `scm.compactFolders` says. */
  readonly isCompact: boolean;
}

/** A row of the list: a folder with what is in it, or a file of whatever is known of it. */
export type FileNode<File extends { readonly path: string }> =
  | {
      readonly name: string;
      readonly children: readonly FileNode<File>[];
    }
  | {
      readonly name: string;
      readonly file: File;
      /** Where it is, in a list without folders. */
      readonly folder?: string;
    };
