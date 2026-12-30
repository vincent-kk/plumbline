import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { isolatedEnvironment } from '@plumbline/tools/src/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { fakeGh } from '@plumbline/tools/src/github/__tests__/helpers/fakeGh';
import {
  fakeGithub,
  type FakeAnswer,
  type SeenRequest,
} from '@plumbline/tools/src/github/__tests__/helpers/fakeGithub';
import {
  openCacheStore,
  resolveCacheFolder,
} from '@plumbline/tools/cache-store';
import { systemKind } from '@plumbline/tools/platform';
import { run } from '../../lib/run';

const MERGED = '2026-01-02T03:04:05Z';
const ID = /[0-9a-f]{40}/g;

/** A pull request, merged or still open, in the words of both ways that GitHub is asked by. */
const pullOf = (number: number, isOpen: boolean) => {
  const common = { number, title: `Work ${number}`, baseRefName: 'main' };
  const base = { ref: 'main', repo: { full_name: 'o/r' } };
  const merged = isOpen ? null : MERGED;
  return {
    ...{ ...common, state: isOpen ? 'OPEN' : 'MERGED', mergedAt: merged },
    ...{ repository: { nameWithOwner: 'o/r' }, base, merged_at: merged },
  };
};

/**
 * A repository whose `origin` is `o/r` on a server, with a made-up `gh` and a made-up GitHub, and the program over all of it. No
 * program and no server of the machine is reached, and the cache is in a home folder of its own.
 * @param options.isSignedIn - Whether `gh` has a token for the server.
 * @param options.origin - The address of `origin`, as somebody writes it.
 * @param options.server - The server that `gh` may be signed in to.
 * @param options.isRefused - Whether GitHub hides the repository from this sign-in, as it does by 404.
 */
export async function programSetup({
  isSignedIn = true,
  isRefused = false,
  origin = 'https://github.com/o/r',
  server: host = 'github.com',
} = {}) {
  const repository = TestRepository.create();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-home-'));
  const gh = fakeGh(isSignedIn ? { tokens: { [host]: 'token' } } : {});
  gh.onPath();
  /** What GitHub knows: the numbers of the pull requests by commit. */
  const numbers = new Map<string, readonly number[]>();
  /** The numbers of those that are not merged yet. */
  const open = new Set<number>();
  const answerTo = ({ body, method, path: asked }: SeenRequest): FakeAnswer => {
    if (isRefused) return { status: 404, body: { message: 'Not Found' } };
    const pullsOf = (id: string) =>
      (numbers.get(id) ?? []).map((number) => pullOf(number, open.has(number)));
    if (method === 'GET') {
      const [id = ''] = asked.match(ID) ?? [];
      return {
        body: pullsOf(id).map((pull) => ({
          ...pull,
          state: pull.merged_at === null ? 'open' : 'closed',
        })),
      };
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
    return {
      body: {
        data: {
          repository: {
            defaultBranchRef: { name: 'main' },
            ...Object.fromEntries(fields),
          },
        },
      },
    };
  };
  const server = await fakeGithub(answerTo);
  repository.run(['config', 'remote.origin.url', origin]);
  /** The servers that something was sent to. */
  const asked = new Set<string>();
  // Where these are set, they and not the home folder say where the cache is: the first on Linux, the second on Windows.
  const environment = isolatedEnvironment({
    ...{ XDG_CACHE_HOME: home, LOCALAPPDATA: home },
  });
  const surroundings = {
    ...{ environment, home, version: '1.2.3' },
    connection: {
      gh: gh.options(),
      addressesOf: (api: { host: string }) => {
        asked.add(api.host);
        return server.addresses;
      },
    },
  };
  /** Runs the program in a folder, and gives its end and what it said. */
  const runIn = async (folder: string, words: readonly string[]) => {
    const answers: string[] = [];
    const told: string[] = [];
    const code = await run(words, {
      ...{ ...surroundings, folder },
      answer: (text) => answers.push(text),
      tell: (text) => told.push(text),
    });
    return { code, answer: answers.join('\n'), told: told.join('\n') };
  };
  return {
    ...{ repository, numbers, open, runIn },
    run: (...words: string[]) => runIn(repository.root, words),
    /** Puts `origin/main` where `main` is, as a push does. */
    push: () =>
      repository.run(['update-ref', 'refs/remotes/origin/main', 'main']),
    requests: () => server.seen.length,
    servers: () => [...asked],
    ghStarts: () => gh.calls().length,
    /** Takes `gh` away with its tokens. */
    signOut: () => gh.dispose(),
    /** Makes a clone beside the repository that lacks the older contents of the files. */
    partialClone: () => {
      const clone = repository.adopt('partial');
      repository.run(['config', 'uploadpack.allowFilter', 'true']);
      repository.run([
        ...['clone', '-q', '--filter=blob:none', '--no-local'],
        ...[`file://${repository.root}`, clone.root],
      ]);
      return clone;
    },
    /**
     * Makes a clone beside the repository that has only the newest commit of `main`, with the same `origin`.
     * @param tags - Tags that are fetched into it, each without what was before it.
     */
    shallowClone: (...tags: readonly string[]) => {
      const clone = repository.adopt('shallow');
      const from = `file://${repository.root}`;
      repository.run([
        ...['clone', '-q', '--depth=1', '--branch=main', from, clone.root],
      ]);
      for (const tag of tags) {
        clone.run(['fetch', '-q', '--depth=1', 'origin', 'tag', tag]);
      }
      clone.run(['config', 'remote.origin.url', origin]);
      return clone;
    },
    /** Counts what is in the cache. */
    entries: async () => {
      const store = openCacheStore({
        folder: resolveCacheFolder({
          ...{ kind: systemKind(), env: surroundings.environment, home },
        }),
        limits: () => ({ maxBytes: Infinity, maxIdleMs: Infinity }),
        log: () => undefined,
      });
      store.open();
      await store.ready;
      const { entries } = await store.stats();
      store.dispose();
      return entries;
    },
    dispose: () => {
      server.dispose();
      gh.dispose();
      repository.dispose();
      fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
