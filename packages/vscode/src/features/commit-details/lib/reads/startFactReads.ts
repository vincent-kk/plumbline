import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import type { CommitReader } from '#vscode/tools/commit-facts';
import type { Sha } from '@plumbline/core/tools/git';
import type { CommitSubject } from '../../types/subject';
import type { FileReads } from './createFileReads';

/** What was read of a commit so far. */
export interface ReadFacts {
  /** Its names; `failed` when git could not give them. */
  readonly info?: CommitInfo | 'failed';
  /** Its message, missing in here when it could not be read, with the commits that it names. */
  readonly told?: {
    readonly message?: string;
    readonly commits: ReadonlyMap<string, Sha>;
  };
  readonly files?: CommitFiles;
  /** Set once the read of the files has ended, also when it failed. */
  readonly areFilesRead?: true;
  /** The pages of the repositories that the remotes name. */
  readonly repositoryUrls?: readonly string[];
}

/**
 * Starts every read of a commit; the hover shares those of its names and its message.
 * @param onMore - Called with each part when it is there, never before this returns.
 */
export function startFactReads(
  reads: CommitReader,
  files: FileReads,
  subject: CommitSubject,
  onMore: (more: ReadFacts) => void,
): void {
  const { worktree, commit } = subject;
  const started = reads.of(worktree, commit);
  void started.info.then((info) => onMore({ info: info ?? 'failed' }));
  void Promise.all([started.message, started.commits]).then(
    ([message, commits]) =>
      onMore({ told: { commits, ...(message !== undefined && { message }) } }),
  );
  void files
    .of(subject)
    .then((listed) =>
      onMore({ areFilesRead: true, ...(listed && { files: listed }) }),
    );
}
