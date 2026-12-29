import type { GithubRepository } from '../../types/remote';
import { repositoryUrl } from './repositoryUrl';

/** Makes the address of a pull request's page, without asking GitHub (card `prt-1`). */
export function pullUrl(
  repository: Omit<GithubRepository, 'kind'>,
  number: number,
): string {
  return `${repositoryUrl(repository)}/pull/${number}`;
}
