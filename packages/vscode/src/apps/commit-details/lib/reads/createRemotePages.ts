import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { SideBarDependencies } from '../../types/sideBarDependencies';

/** The pages of the repositories that the remotes of a worktree name. */
export interface RemotePages {
  /** Reads them once; none when git cannot tell, which is not kept. */
  of(wt: RepoWorktree): Promise<readonly string[]>;
  forget(wt: RepoWorktree): void;
  /** Forgets all of them, as after a change of the settings about hosts. */
  clear(): void;
}

/** Creates the memory of those pages. */
export function createRemotePages({
  readRepositoryUrls,
}: Pick<SideBarDependencies, 'readRepositoryUrls'>): RemotePages {
  const known = new Map<string, Promise<readonly string[]>>();
  const read = async (wt: RepoWorktree) => {
    const urls = await readRepositoryUrls(wt);
    if (urls === undefined) {
      known.delete(wt.gitDir);
    }
    return urls ?? [];
  };
  return {
    of: (wt) => {
      const urls = known.get(wt.gitDir) ?? read(wt);
      known.set(wt.gitDir, urls);
      return urls;
    },
    forget: ({ gitDir }) => void known.delete(gitDir),
    clear: () => known.clear(),
  };
}
