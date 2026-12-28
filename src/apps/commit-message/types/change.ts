/** Why only the name of a file is sent. */
export type Withheld =
  /** A rule of the user names it. */
  | 'rule'
  | 'binary'
  | 'submodule'
  /** An untracked symbolic link or folder. */
  | 'no-file'
  /** An untracked file that is too large, or one of too many. */
  | 'large'
  | 'generated';

/** Lines of a patch, from the first `@@` on. */
export interface PatchLines {
  readonly lines: readonly string[];
  /** How many more there are. */
  readonly more: number;
  /** One of the lines is not whole. */
  readonly isCut?: boolean;
}

/** One file of the commit. */
export interface Change extends PatchLines {
  readonly path: string;
  /** The former path of a renamed file. */
  readonly oldPath?: string;
  readonly status: 'added' | 'deleted' | 'modified' | 'renamed' | 'retyped';
  /** Lines; missing for a binary file and for one that was not read. */
  readonly additions?: number;
  readonly deletions?: number;
  /** Missing when its lines may be sent. */
  readonly withheld?: Withheld;
}
