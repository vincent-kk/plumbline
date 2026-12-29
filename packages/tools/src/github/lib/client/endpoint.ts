import type { ApiAddresses } from '../../constants/api';
import type { GithubRepository } from '../../types/remote';
import type { Ask } from './sendWithToken';

/** Where a question about a repository goes. */
export interface Endpoint {
  /** Sends a request with the token of the host. */
  readonly ask: Ask;
  /** The addresses of the host. */
  readonly addresses: ApiAddresses;
  readonly repository: GithubRepository;
}
