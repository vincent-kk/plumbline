import type { RepoWorktree } from '#core/tools/repo';

/**
 * Names one path of one worktree in the engine's memory.
 * @param wt - The worktree; its git folder is the first part of the name.
 * @param path - The path's bytes.
 * @returns The git folder, a NUL and the path in hexadecimal.
 */
export function slotOf(wt: RepoWorktree, path: Uint8Array): string {
  return `${wt.gitDir}\0${Buffer.from(path).toString('hex')}`;
}
