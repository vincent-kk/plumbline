import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { isolatedEnvironment } from '@plumbline/core/src/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import {
  fakeGithub,
  type FakeAnswer,
  type SeenRequest,
} from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import { run } from '../../lib/run';

const MERGED = '2026-01-02T03:04:05Z';
const ID = /[0-9a-f]{40}/g;

/** A merged pull request in the words of both ways that GitHub is asked by. */
const pullOf = (number: number) => {
  const common = { number, title: `Work ${number}` };
  const base = { ref: 'main', repo: { full_name: 'o/r' } };
  return {
    ...{ ...common, state: 'MERGED', mergedAt: MERGED, baseRefName: 'main' },
    ...{ repository: { nameWithOwner: 'o/r' }, base, merged_at: MERGED },
  };
};

/**
 * A repository whose `origin` is `o/r` on github.com, with a made-up `gh` and a made-up GitHub, and the program over all of it. No
 * program and no server of the machine is reached, and the cache is in a home folder of its own.
 * @param options.isSignedIn - Whether `gh` has a token.
 */
export async function programSetup({ isSignedIn = true } = {}) {
  const repository = TestRepository.create();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-home-'));
  const gh = fakeGh(isSignedIn ? { tokens: { 'github.com': 'token' } } : {});
  gh.onPath();
  /** What GitHub knows: the numbers of the pull requests by commit. */
  const numbers = new Map<string, readonly number[]>();
  const answerTo = ({ body, method, path: asked }: SeenRequest): FakeAnswer => {
    const pullsOf = (id: string) => (numbers.get(id) ?? []).map(pullOf);
    if (method === 'GET') {
      const [id = ''] = asked.match(ID) ?? [];
      const pulls = pullsOf(id).map((pull) => ({ ...pull, state: 'closed' }));
      return { body: pulls };
    }
    const fields = (body.match(ID) ?? []).map((id, at) => [
      `c${at}`,
      {
        associatedPullRequests: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: pullsOf(id),
        },
      },
    ]);
    const known = { defaultBranchRef: { name: 'main' } };
    const found = { ...known, ...Object.fromEntries(fields) };
    return { body: { data: { repository: found } } };
  };
  const server = await fakeGithub(answerTo);
  repository.run(['config', 'remote.origin.url', 'https://github.com/o/r']);
  return {
    ...{ repository, home, numbers },
    /** Puts `origin/main` where `main` is, as a push does. */
    push: () =>
      repository.run(['update-ref', 'refs/remotes/origin/main', 'main']),
    requests: () => server.seen.length,
    ghStarts: () => gh.calls().length,
    /** Runs the program in the repository, and gives its end and what it said. */
    run: async (...words: string[]) => {
      const answers: string[] = [];
      const told: string[] = [];
      const code = await run(words, {
        ...{ environment: isolatedEnvironment(), home, version: '1.2.3' },
        folder: repository.root,
        answer: (text) => answers.push(text),
        tell: (text) => told.push(text),
        connection: { gh: gh.options(), addressesOf: () => server.addresses },
      });
      return { code, answer: answers.join('\n'), told: told.join('\n') };
    },
    dispose: () => {
      server.dispose();
      gh.dispose();
      repository.dispose();
      fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
