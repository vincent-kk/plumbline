import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import type { Sha } from '@plumbline/core/tools/git';
import type { CommitSubject } from './subject';

/** What is known of the commit that is shown; what could not be read is missing. */
export interface DetailsFacts {
  readonly subject: CommitSubject;
  readonly info: CommitInfo;
  readonly message?: string;
  /** The commits of this repository that the message names, by the ids it uses. */
  readonly commits: ReadonlyMap<string, Sha>;
  readonly files?: CommitFiles;
  readonly trace?: PullTrace;
  /** The pages of the repositories the remotes name, once they were needed. */
  readonly repositoryUrls?: readonly string[];
  /** Where the token in use came from. */
  readonly authSource?: 'gh' | 'vscode';
  /** The picture of the author, to be drawn as it is; missing when the user wants none. */
  readonly picture?: string;
}
