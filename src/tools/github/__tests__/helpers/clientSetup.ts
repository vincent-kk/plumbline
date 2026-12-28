import { createGithubClient } from '../../lib/client/createGithubClient';
import type { RequestEnd } from '../../types/pulls';
import type { GithubRepository } from '../../types/remote';
import { fakeGh, type FakeGhBehavior } from './fakeGh';
import { fakeGithub, type FakeAnswer, type SeenRequest } from './fakeGithub';

/** The repository the client tests ask about. */
export const REPOSITORY: GithubRepository = {
  host: 'github.com',
  kind: 'github',
  owner: 'o',
  repo: 'r',
};

/** A full commit id made of one digit. */
export const commit = (digit: string) => digit.repeat(40);

/** A REST pull request of `o/r`, merged at `merged` when it is given. */
export const restPull = (number: number, merged?: string) => ({
  number,
  state: merged === undefined ? 'open' : 'closed',
  merged_at: merged ?? null,
  base: { ref: 'main', repo: { full_name: 'o/r', default_branch: 'trunk' } },
});

/** The token the fake `gh` gives at its first start; `token-2` at its second. */
export const FIRST_TOKEN = 'token-1';

/** A client over a fake `gh` and a fake server; `dispose` ends all three. */
export async function clientSetup(
  answer: (request: SeenRequest, index: number) => FakeAnswer,
  gh: FakeGhBehavior = { tokens: { 'github.com': 'token-$count' } },
) {
  const fake = fakeGh(gh);
  fake.onPath();
  const server = await fakeGithub(answer);
  const ends: RequestEnd[] = [];
  const client = createGithubClient({
    gh: fake.options(),
    builtIn: {
      readSession: async () => undefined,
      enterpriseServers: () => [],
    },
    accountOf: () => undefined,
    addressesOf: () => server.addresses,
    writeRestMs: 1,
    onRequestEnd: (end) => ends.push(end),
  });
  return {
    client,
    server,
    ends,
    ghStarts: () => fake.calls().length,
    holdGh: fake.hold,
    releaseGh: fake.release,
    dispose: () => {
      client.dispose();
      server.dispose();
      fake.dispose();
    },
  };
}
