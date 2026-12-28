/** One version of a family of models. */
export interface NamedVersion {
  /** In lowercase, such as `opus`. */
  readonly family: string;
  /** Its numbers, the greatest first. */
  readonly version: readonly number[];
}

/** The form of the names of a maker. */
export interface NameShape {
  /** Has the groups `family`, `version` and `date`. */
  readonly form: RegExp;
  /** Writes the name of a version without a date. */
  readonly write: (named: NamedVersion) => string;
}
