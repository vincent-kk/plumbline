/** git's letter for a file that a commit has and its parent has not. */
export const ADDED = 'A';
/** For a file that only the parent has. */
export const DELETED = 'D';
/** For a change with two paths, the former one first. */
export const RENAMED_OR_COPIED: readonly string[] = ['R', 'C'];
