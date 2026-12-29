import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import {
  fakeGithub,
  type FakeAnswer,
  type SeenRequest,
} from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';

/** What a rehearsal can meet. */
export const REHEARSALS = [
  'right',
  'needs-text',
  'refused',
  'lost',
  'not-own',
  'signed-out',
] as const;
export type Rehearsal = (typeof REHEARSALS)[number];

/** The pull request of a rehearsal; no such repository is asked for. */
export const REHEARSED = 'https://github.com/o/r/pull/7';
const FILES = 60;

interface SentReview {
  readonly commitOID: string;
  readonly body: string;
  readonly threads: readonly {
    readonly path: string;
    readonly line: number;
    readonly body: string;
  }[];
}

/** Makes the repository of the pull request: many new files, and one with lines in the middle. */
function madeRepository() {
  const repository = TestRepository.create();
  const lines = Array.from({ length: 20 }, (_, at) => `${at}\n`);
  repository.write('middle.txt', lines.join(''));
  const base = repository.commit('Seed');
  repository.write('middle.txt', lines.toSpliced(10, 0, 'new\n').join(''));
  for (let at = 1; at < FILES; at++) {
    repository.write(`f${at}.txt`, `${at}\n`);
  }
  const head = repository.commit('Work');
  repository.run([
    ...['remote', 'add', 'origin', 'https://github.com/o/r.git'],
  ]);
  return { base, head, repository };
}

/** Starts a fake `gh` and a fake GitHub of this machine that keeps what it is sent. */
export async function rehearsedSending(rehearsal: Rehearsal) {
  const { base, head, repository } = madeRepository();
  const gh = fakeGh(
    rehearsal === 'signed-out' ? {} : { tokens: { 'github.com': 'made-up' } },
  );
  gh.onPath();
  const reviews: (SentReview & { readonly createdAt: string })[] = [];
  const paths = [
    'middle.txt',
    ...Array.from({ length: FILES - 1 }, (_, at) => `f${at + 1}.txt`),
  ];
  const viewed = new Set(['f1.txt']);
  const refusal = (message: string): FakeAnswer => ({
    body: {
      data: { review: null },
      errors: [{ type: 'UNPROCESSABLE', path: ['review'], message }],
    },
  });
  const write = (variables: Readonly<Record<string, object>>): FakeAnswer => {
    const review = variables.review as SentReview | undefined;
    if (review !== undefined) {
      if (rehearsal === 'lost') {
        return { status: 502 };
      }
      if (rehearsal === 'refused') {
        return refusal('Not here');
      }
      if (rehearsal === 'needs-text' && review.body === '') {
        return refusal('Body is needed');
      }
      if (review.commitOID !== head) {
        return refusal('The commit is not part of the pull request');
      }
      reviews.push({ ...review, createdAt: new Date().toISOString() });
    }
    const taken = Object.entries(variables).map(([name, input]) => {
      const { path } = input as { path?: string };
      const isViewed = queryOf.get(name)?.startsWith('Mark');
      if (path !== undefined) {
        viewed[isViewed ? 'add' : 'delete'](path);
      }
      return [
        name,
        path === undefined
          ? { pullRequestReview: { id: `PRR_${reviews.length}` } }
          : { clientMutationId: null },
      ];
    });
    return { body: { data: Object.fromEntries(taken) } };
  };
  /** The kind of each input of the last request that writes. */
  let queryOf = new Map<string, string>();
  const answer = ({ body }: SeenRequest): FakeAnswer => {
    const { query, variables } = JSON.parse(body) as {
      query: string;
      variables: Record<string, object>;
    };
    if (query.startsWith('mutation')) {
      queryOf = new Map(
        Array.from(query.matchAll(/\$(\w+): (\w+)!/g), ([, name, kind]) => [
          ...([name ?? '', kind ?? ''] as const),
        ]),
      );
      return write(variables);
    }
    const nodes = paths.map((path) => ({
      path,
      viewerViewedState: viewed.has(path) ? 'VIEWED' : 'UNVIEWED',
    }));
    const pageInfo = { hasNextPage: false, endCursor: null };
    const pullRequest = {
      ...{ number: 7, title: 'Work', state: 'OPEN', id: 'PR_7' },
      ...{ baseRefName: 'main', baseRefOid: base, headRefOid: head },
      ...{ mergeCommit: null, changedFiles: FILES, additions: FILES },
      ...{ deletions: 0, bodyHTML: '', author: { login: 'me' } },
      ...{ updatedAt: '2026-01-02T03:04:05Z', headRefName: 'work' },
      ...{ isCrossRepository: false, headRef: { id: 'REF_7' } },
      viewerDidAuthor: rehearsal !== 'not-own',
      ...{ all: { totalCount: 1 }, reviewDecision: null },
      ...{ commits: { nodes: [] }, files: { pageInfo, nodes } },
      reviewThreads: { pageInfo, nodes: [] },
      reviews: {
        nodes: reviews.map((one, at) => ({
          ...{ id: `PRR_${at + 1}`, viewerDidAuthor: true, state: 'COMMENTED' },
          ...{ body: one.body, createdAt: one.createdAt },
          commit: { oid: one.commitOID },
          comments: {
            totalCount: one.threads.length,
            nodes: one.threads.map(({ body: said, line, path }) => ({
              ...{ path, originalLine: line, body: said },
            })),
          },
        })),
      },
    };
    const viewer = { login: 'me' };
    return { body: { data: { viewer, repository: { pullRequest } } } };
  };
  const server = await fakeGithub(answer);
  return {
    folder: repository.root,
    gh: gh.options(),
    addressesOf: () => server.addresses,
    dispose: () => {
      server.dispose();
      gh.dispose();
      repository.dispose();
    },
  };
}
