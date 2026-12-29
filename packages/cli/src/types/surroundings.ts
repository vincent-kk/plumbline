import type { Environment } from '@plumbline/core/tools/platform';
import type { GithubClientOptions } from '@plumbline/core/tools/github';

/** What the program takes from the process that it runs in, so that a test can give something else. */
export interface Surroundings {
  readonly environment: Environment;
  /** The home folder of the user, below which the cache is. */
  readonly home: string;
  /** Where the program was started; the files it is asked about are named from there. */
  readonly folder: string;
  readonly version: string;
  /** Takes the answer, whole. */
  readonly answer: (text: string) => void;
  /** Takes what is told beside the answer, such as why there is none. */
  readonly tell: (text: string) => void;
  /** Takes the place of the user's `gh` and of GitHub; only for a test, with programs and servers of its own. */
  readonly connection?: Pick<GithubClientOptions, 'addressesOf' | 'gh'>;
}
