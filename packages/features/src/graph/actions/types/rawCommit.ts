import type { Sha } from '@plumbline/tools/git';

/** A commit as it is stored. */
export interface RawCommit {
  readonly commit: Sha;
  readonly tree: Sha;
  readonly parents: readonly Sha[];
  /** `<name> <<mail>> <seconds> <zone>`, in the encoding of the commit. */
  readonly author: Uint8Array;
  /** The name of the encoding, when it is not UTF-8. */
  readonly encoding?: string;
  readonly message: Uint8Array;
  readonly hasSignature: boolean;
}

/** What a new commit has to be, byte for byte. */
export type WantedCommit = Omit<RawCommit, 'hasSignature'>;

/** A commit with the files it was made on. */
export type ReplayedCommit = RawCommit & { readonly parentTree: Sha };
