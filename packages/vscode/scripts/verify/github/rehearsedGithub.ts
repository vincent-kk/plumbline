import { pullAnswers } from '#vscode/__tests__/extension/pullAnswers';
import {
  reviewAnswers,
  type ReviewedPull,
} from '#vscode/__tests__/extension/reviewAnswers';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import {
  fakeGithub,
  type FakeAnswer,
  type SeenRequest,
} from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import { pageOf } from '@plumbline/core/src/tools/github/__tests__/helpers/pageOf';
import { SQUASHED } from '../../measure/github/askSquashedHeads';
import type { StoredCommit } from './createChecks';

/** What a rehearsal can meet: `other` has two answers that are not as expected. */
export const REHEARSALS = [
  'right',
  'other',
  'signed-out',
  'limited',
  'silent',
] as const;
export type Rehearsal = (typeof REHEARSALS)[number];

const PICTURE = 'https://avatars.githubusercontent.com/u/1?v=4';
const OPEN: ReviewedPull = {
  ...{ number: 20_000, base: 'a'.repeat(40), head: 'b'.repeat(40) },
  ...{ files: 1, additions: 1, deletions: 0 },
};

/** The files of the pull request whose pages are asked for from both ends. */
const FILES = 250;

/** Gives a page of these files, from the end that the question names. */
const filesPage = (request: SeenRequest): FakeAnswer => {
  const { query, variables } = JSON.parse(request.body) as {
    query: string;
    variables: { cursor?: string };
  };
  const { cursor } = variables;
  const isFromEnd = query.includes('last: 100');
  const asked = isFromEnd ? { isFromEnd, before: cursor } : { after: cursor };
  const files = pageOf(FILES, asked, (at) => ({ path: `made-up/${at}` }));
  const pullRequest = { changedFiles: FILES, files };
  return { body: { data: { repository: { pullRequest } } } };
};

/** Gives a list of two pages, each with the open pull request. */
const listPage = (request: SeenRequest): FakeAnswer | undefined => {
  const { variables } = JSON.parse(request.body) as {
    variables: { after?: string };
  };
  const answer = reviewAnswers(request, [OPEN]);
  if (answer === undefined || answer === 'never') {
    return answer;
  }
  const { data } = answer.body as {
    data: { repository: { all: object } };
  };
  const hasNextPage = variables.after === undefined;
  const all = {
    ...data.repository.all,
    pageInfo: { hasNextPage, endCursor: 'c' },
  };
  return { body: { data: { ...data, repository: { all } } } };
};

/** Adds the pictures, and leaves out the commits GitHub does not have. */
const withPictures = (
  answer: FakeAnswer,
  isKnown: boolean,
  hasPictures: boolean,
): FakeAnswer => {
  if (answer === 'never') {
    return answer;
  }
  const { data } = answer.body as {
    data: { repository: Record<string, object> };
  };
  const repository = Object.fromEntries(
    Object.entries(data.repository).map(([field, value]) => [
      field,
      !/^c\d+$/.test(field)
        ? value
        : isKnown
          ? { ...value, ...(hasPictures && { author: { avatarUrl: PICTURE } }) }
          : null,
    ]),
  );
  return { body: { data: { repository } } };
};

/**
 * Starts a fake `gh` and a fake GitHub on this machine for a rehearsal of the checks.
 * @param sample - The commits that have the stored pull requests.
 */
export async function rehearsedGithub(
  rehearsal: Rehearsal,
  sample: readonly StoredCommit[],
) {
  const gh = fakeGh(
    rehearsal === 'signed-out' ? {} : { tokens: { 'github.com': 'made-up' } },
  );
  gh.onPath();
  const squashed = [...SQUASHED].map(([number, merge]): ReviewedPull => ({
    ...OPEN,
    ...{ number, merge, base: merge, head: String(number).padStart(40, '0') },
  }));
  const numbersOf = (commit: string) =>
    sample.find((one) => one.commit === commit)?.merged ??
    squashed.filter(({ head }) => head === commit).map(({ number }) => number);
  const answer = (request: SeenRequest): FakeAnswer => {
    const { body } = request;
    if (rehearsal === 'silent') {
      return 'never';
    }
    if (rehearsal === 'limited') {
      return { status: 429, headers: { 'retry-after': '600' } };
    }
    if (body.includes('{ changedFiles files(')) {
      return filesPage(request);
    }
    const list = body.includes('all: pullRequests')
      ? listPage(request)
      : undefined;
    if (list !== undefined) {
      return rehearsal === 'other' && body.includes('"after"')
        ? { status: 502 }
        : list;
    }
    if (body.includes('pullRequest(')) {
      return (
        reviewAnswers(request, [OPEN, ...squashed]) ?? {
          body: {
            data: { repository: { pullRequest: null } },
            errors: [
              { type: 'NOT_FOUND', path: ['repository', 'pullRequest'] },
            ],
          },
        }
      );
    }
    const said = pullAnswers(
      request,
      (commit) =>
        numbersOf(commit).map((number) => ({ number, state: 'MERGED' })),
      'cli/cli',
    );
    return body === ''
      ? said
      : withPictures(
          said,
          !body.includes('1'.repeat(40)),
          // The author of the one commit asked about alone has no account.
          body.includes('c1: ') &&
            !(rehearsal === 'other' && body.includes('c24: ')),
        );
  };
  const server = await fakeGithub(answer);
  return {
    gh: gh.options(),
    addressesOf: () => server.addresses,
    dispose: () => {
      server.dispose();
      gh.dispose();
    },
  };
}
