import type { Sha } from '@plumbline/core/tools/git';

/** Where a text of somebody else may lead. */
export interface LinkPlaces {
  /** The page of the repository on GitHub; numbers stay text without it. */
  readonly repositoryUrl?: string;
  /** The commits that are here, by the ids a message names them with. */
  readonly commits: ReadonlyMap<string, Sha>;
  /** Set when the links of a message would make the hover longer than VS Code reads. */
  readonly isWithoutLinks?: true;
}
