import type { Sha } from '@plumbline/core/tools/git';

/** A file that differs between two commits, as far as its documents need it. */
export interface ChangedFile {
  readonly status: 'added' | 'deleted' | 'modified' | 'renamed' | 'retyped';
  /** The path in the newer commit; in the older one for a deleted file. Read as UTF-8. */
  readonly path: string;
  /** The path in the older commit, only for a renamed file. */
  readonly oldPath?: string;
  /** git's file modes, such as `100755`; zeros on the side that has no file. */
  readonly oldMode: string;
  readonly newMode: string;
  /** Full ids of the contents; zeros on the side that has none, a commit for a submodule. */
  readonly oldId: Sha;
  readonly newId: Sha;
}
