import type { Sha } from '@plumbline/core/tools/git';

/** The argument of a command that acts on a line of a document. */
export interface LineLink {
  /** The document's URI as text. */
  readonly uri: string;
  /** Counted from 0. */
  readonly line: number;
  /** The commit shown for the line; the command does not act on any other. */
  readonly commit?: Sha;
}
