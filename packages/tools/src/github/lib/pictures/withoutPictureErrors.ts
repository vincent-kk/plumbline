/** Where an error of `buildPullsQuery` is about the author of a commit only; the group is the field of the commit. */
const AUTHOR_PATH = /^repository,(c\d+),author(?:,|$)/;

/** The errors of an answer, apart from those about authors. */
export interface SplitErrors {
  /** In whatever form they came. */
  readonly errors: unknown;
  /** The fields of the commits whose picture GitHub refused. */
  readonly refusedPictures: ReadonlySet<string>;
}

/**
 * Leaves out the errors about authors, so that a picture GitHub refuses fails no answer about
 * pull requests.
 * @param errors - The field `errors` of the body, in whatever form it came.
 */
export function withoutPictureErrors(errors: unknown): SplitErrors {
  const refusedPictures = new Set<string>();
  if (!Array.isArray(errors)) {
    return { errors, refusedPictures };
  }
  const others = errors.filter((error: { path?: unknown } | null) => {
    const field = AUTHOR_PATH.exec(String(error?.path))?.[1];
    if (field !== undefined) {
      refusedPictures.add(field);
    }
    return field === undefined;
  });
  return { errors: others, refusedPictures };
}
