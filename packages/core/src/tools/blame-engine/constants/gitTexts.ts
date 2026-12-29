import { fieldsForm } from '#core/tools/git';

const COMMIT_FIELDS = fieldsForm(['%H', '%aN', '%aE', '%at', '%s']);

/**
 * The `log` format of one commit's display fields: id, mapped author name and mail,
 * author time and summary, NUL-separated.
 */
export const COMMIT_FIELDS_FORMAT = COMMIT_FIELDS.option;

/** How many fields it prints. */
export const COMMIT_FIELDS_COUNT = COMMIT_FIELDS.count;

/** Makes `log` follow one file across renames. */
export const FOLLOW_RENAMES = '--follow';

/**
 * Makes `log` compare a merge with each of its parents, where it shows no changes by
 * default: a merge can rename too, as when one side moved a folder the other added to.
 */
export const EACH_PARENT = '--diff-merges=separate';

/** Makes `log` print each change as modes, object ids, a status letter and the paths. */
export const RAW_CHANGES = '--raw';

/** Prints object ids in full in `--raw` output. */
export const FULL_OBJECT_IDS = '--no-abbrev';

/** Leaves the commit's own text out of `log` output. */
export const NO_COMMIT_TEXT = '--format=';

/** The object type `cat-file` takes to print a file's raw bytes. */
export const BLOB_OBJECT_TYPE = 'blob';

/** The start of a partial clone filter that leaves out trees, such as `tree:0`. */
export const TREE_FILTER_PREFIX = 'tree:';
