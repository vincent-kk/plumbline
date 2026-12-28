import type { GithubRepository } from '../../types/remote';

/** Makes the address of a repository's page, without asking GitHub. */
export function repositoryUrl({
  host,
  owner,
  repo,
}: Omit<GithubRepository, 'kind'>): string {
  return `https://${host}/${owner}/${repo}`;
}
