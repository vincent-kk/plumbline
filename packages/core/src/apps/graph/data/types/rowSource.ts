import type { Sha } from '#core/tools/git';

/** One commit as the graph shows it. */
export interface RowSource {
  readonly commit: Sha;
  /** The parents its lines lead to. */
  readonly parents: readonly Sha[];
  /** A sum of `ROW_FLAG`. */
  readonly flags: number;
}
