import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import { createKeptReads, valueOf } from '#vscode/tools/commit-facts';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { SIDE_BAR } from '../../constants/presentation';
import type { CommitSubject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';

/** Commits whose files are kept, the last ones asked for. */
const KEPT = 16;

/** What the key of a read ends with that has the numbers of lines, and of one that has none. */
const FORM = { counted: 'counted', names: 'names' } as const;

/** The files of the commits that were shown. */
export interface FileReads {
  /** Reads those of a commit in the background; a read of another that still runs is ended. */
  of(subject: CommitSubject): Promise<CommitFiles | undefined>;
  /** Ends the read that runs, when nobody can see its answer any more. */
  end(): void;
  /** Forgets those of a worktree, whose repository may answer otherwise now. */
  forget(wt: RepoWorktree): void;
  dispose(): void;
}

/**
 * Creates the reads. They fetch nothing in a partial clone, since nobody asked for them.
 * @param showsLines - Whether somebody sees how many lines changed in each file, now that the files are asked for. The lines
 *   of a large commit take most of the time, so they are else left out.
 */
export function createFileReads(
  { history }: Pick<SideBarDependencies, 'history'>,
  showsLines: () => boolean = () => true,
): FileReads {
  const reads = createKeptReads<Promise<CommitFiles | undefined>>(KEPT);
  /** The keys of those that run. */
  const running = new Set<string>();
  /** The commit whose read failed last, since each redraw of it asks again. */
  let failed: string | undefined;
  /** Ends the reads of all other commits. */
  const stopOthers = (own?: string) => {
    for (const key of running) {
      if (own === undefined || !key.startsWith(own)) {
        reads.forget(key);
        running.delete(key);
      }
    }
  };
  return {
    end: () => {
      failed = undefined;
      stopOthers();
    },
    of: ({ worktree, commit }) => {
      const own = `${worktree.gitDir}\0${commit}\0`;
      stopOthers(own);
      if (failed === own) {
        return Promise.resolve(undefined);
      }
      failed = undefined;
      const countsLines = showsLines() || reads.has(own + FORM.counted);
      const key = own + (countsLines ? FORM.counted : FORM.names);
      return reads.of(key, ({ signal, onFailure }) => {
        running.add(key);
        const read = valueOf(
          () =>
            history.readFiles(worktree, commit, SIDE_BAR.filesMax, {
              ...{ signal, countsLines },
            }),
          () => {
            failed = signal.aborted ? failed : own;
            onFailure();
          },
        );
        void read.then(() => {
          // One that was ended may be running again under the same key.
          if (!signal.aborted) {
            running.delete(key);
          }
        });
        return read;
      });
    },
    forget: ({ gitDir }) => {
      failed = undefined;
      reads.forget(`${gitDir}\0`);
    },
    dispose: () => reads.forget(''),
  };
}
