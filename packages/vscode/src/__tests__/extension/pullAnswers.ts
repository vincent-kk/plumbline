// The answers of a fake GitHub to the two requests of the extension, REST for one commit
// and GraphQL for several, from what a check says about each commit.
import type {
  FakeAnswer,
  SeenRequest,
} from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';

/** A pull request into `main`. */
export interface SaidPull {
  readonly number: number;
  readonly state: 'MERGED' | 'OPEN';
}

const CREATED_AT = '2026-01-01T00:00:00Z';
const MERGED_AT = '2026-02-01T00:00:00Z';

/** A pull request as GraphQL gives it. */
const nodeOf = ({ number, state }: SaidPull, name: string) => ({
  __typename: 'PullRequest',
  number,
  state,
  title: `Title ${number}`,
  createdAt: CREATED_AT,
  closedAt: state === 'OPEN' ? null : MERGED_AT,
  mergedAt: state === 'OPEN' ? null : MERGED_AT,
  baseRefName: 'main',
  repository: { nameWithOwner: name },
});

/**
 * Answers one request; a pull request asked for by its number is a merged one.
 * @param say - Gives a commit's pull requests.
 * @param name - The repository they live in.
 */
export function pullAnswers(
  { path, body }: SeenRequest,
  say: (commit: string) => readonly SaidPull[],
  name = 'o/r',
): FakeAnswer {
  const rest = /\/commits\/([0-9a-f]+)\/pulls/.exec(path)?.[1];
  if (rest !== undefined) {
    return {
      body: say(rest).map(({ number, state }) => ({
        number,
        state: state === 'OPEN' ? 'open' : 'closed',
        title: `Title ${number}`,
        created_at: CREATED_AT,
        closed_at: state === 'OPEN' ? null : MERGED_AT,
        merged_at: state === 'OPEN' ? null : MERGED_AT,
        base: {
          ref: 'main',
          repo: { full_name: name, default_branch: 'main' },
        },
      })),
    };
  }
  const fields = [...body.matchAll(/(c\d+): object\(oid: \\"([0-9a-f]+)/g)].map(
    ([, field, commit = '']) => [
      field,
      {
        associatedPullRequests: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: say(commit).map((pull) => nodeOf(pull, name)),
        },
      },
    ],
  );
  const numbered = [
    ...body.matchAll(/(p\d+): issueOrPullRequest\(number: (\d+)\)/g),
  ].map(([, field, number]) => [
    field,
    nodeOf({ number: Number(number), state: 'MERGED' }, name),
  ]);
  return {
    body: {
      data: {
        repository: {
          defaultBranchRef: { name: 'main' },
          ...Object.fromEntries([...fields, ...numbered]),
        },
      },
    },
  };
}
