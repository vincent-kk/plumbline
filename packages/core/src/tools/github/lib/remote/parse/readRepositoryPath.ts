import type { RemoteAddress } from '#core/tools/github/types/remote';
import { isRepositoryName } from '../isRepositoryName';

/** What a path says about the repository. */
type RepositoryPath = Pick<
  RemoteAddress,
  'pathPrefix' | 'owner' | 'repo' | 'isRepositoryPath'
>;

const NOT_A_REPOSITORY: RepositoryPath = {
  pathPrefix: '',
  isRepositoryPath: false,
};

/** The decoded segments, or none when an escape is malformed or hides a separator. */
function segmentsOf(path: string): string[] {
  try {
    const all = path.split('/').filter(Boolean).map(decodeURIComponent);
    return all.some((segment) => /[/\\\0]/.test(segment)) ? [] : all;
  } catch {
    return [];
  }
}

/**
 * Reads owner and repository from the path of an address.
 * @param path - The path after the host, with or without a leading `/`.
 * @returns The last two segments, without `.git`, and whether GitHub uses such a path: no
 *   prefix, valid names, and not the wiki, whose commits are not the repository's.
 */
export function readRepositoryPath(path: string): RepositoryPath {
  const segments = segmentsOf(path);
  const repo = segments.at(-1)?.replace(/\.git$/, '');
  const owner = segments.at(-2);
  if (owner === undefined || repo === undefined || repo === '') {
    return NOT_A_REPOSITORY;
  }
  const pathPrefix = segments.slice(0, -2).join('/');
  return {
    pathPrefix,
    owner,
    repo,
    isRepositoryPath:
      pathPrefix === '' &&
      isRepositoryName(owner) &&
      isRepositoryName(repo) &&
      !/\.wiki$/i.test(repo),
  };
}
