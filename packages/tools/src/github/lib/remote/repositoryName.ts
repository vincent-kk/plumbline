import type { GithubRepository } from '../../types/remote';

/** Names a repository for comparisons and memory keys; GitHub ignores case in it. */
export function repositoryName({
  host,
  owner,
  repo,
}: GithubRepository): string {
  return `${host}/${owner}/${repo}`.toLowerCase();
}
