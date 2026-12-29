import type { Result } from '#core/tools/git';
import type { PullPart, PullPieces } from '#core/tools/github/types/openedPull';
import type { GithubFailure } from '#core/tools/github/types/pulls';
import { askQuery } from '#core/tools/github/lib/client/askQuery';
import type { Endpoint } from '#core/tools/github/lib/client/endpoint';
import { readPieces } from '../readPieces';

/** Which pieces of a pull request one question asks for. */
export interface AskedPieces {
  readonly fields: readonly string[];
  /** The parts that `fields` ask for. */
  readonly parts: ReadonlySet<PullPart>;
  /** By the names that `fields` give them. They are texts of the server and go into variables alone. */
  readonly cursors: Readonly<Record<string, string>>;
}

/** Asks one question for some files or conversations of a pull request, or for both. */
export function askPieces(
  endpoint: Endpoint,
  number: number,
  { cursors, fields, parts }: AskedPieces,
  signal: AbortSignal | undefined,
): Promise<Result<PullPieces, GithubFailure>> {
  const { owner, repo } = endpoint.repository;
  const declared = Object.keys(cursors).map((name) => `, $${name}: String!`);
  const query = `query ($owner: String!, $name: String!, $number: Int!${declared.join('')}) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { ${fields.join(' ')} } } }`;
  return askQuery(
    endpoint,
    { query, variables: { owner, name: repo, number, ...cursors } },
    ({ data }) => {
      const { repository } = (data ?? {}) as {
        repository?: { pullRequest?: object | null } | null;
      };
      const pieces = readPieces(repository?.pullRequest ?? {}, parts);
      return pieces && { value: pieces };
    },
    signal,
  );
}
