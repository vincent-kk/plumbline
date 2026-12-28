// The host of the graph over a real repository, which is only read. measureOpening.mjs bundles it for Node and puts the
// parts of the measured checkout in the place of `measured:*`. What VS Code has is left out. The pull requests are looked
// up as in the product, since that calls git too, but GitHub is made up and knows none.
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createCommitInfoReader } from 'measured:commits';
import { createGitRunner } from 'measured:git';
import { createGraphHost } from 'measured:host';
import { createMemoryCacheStore } from 'measured:store';
import { createPullTracer } from 'measured:tracer';

const nothing = { dispose: () => undefined };
/** About as long as GitHub takes. */
const ANSWER_MS = 400;
const answer = (value) =>
  new Promise((done) => setTimeout(() => done({ ok: true, value }), ANSWER_MS));
const noPulls = (commits) =>
  answer({
    commits: commits.map((commit) => ({
      ...{ commit, known: true, complete: true, pulls: [] },
    })),
  });
const GITHUB = {
  pullsOfCommit: (_, commit) => noPulls([commit]),
  pullsOfCommits: (_, commits) => noPulls(commits),
  pullsByNumber: (_, numbers) => answer({ pulls: [], noPulls: numbers }),
};

/**
 * Opens a repository as the tab of the graph does.
 * @param post - Takes what the page is told.
 * @returns What hears the page, what goes to a commit, each call of git with its times in milliseconds since then, and `now`, which
 *   gives that time.
 */
export function openRepository(root, processorCount, post) {
  const from = performance.now();
  const calls = [];
  const real = createGitRunner({ environment: process.env, processorCount });
  const begin = ([name]) => {
    const call = { name, asked: performance.now() - from };
    calls.push(call);
    return () => (call.ended = performance.now() - from);
  };
  const runner = {
    ...real,
    run: (wt, args, options) => {
      const end = begin(args);
      return real.run(wt, args, options).finally(end);
    },
    stream: async function* (wt, args, options) {
      const end = begin(args);
      try {
        yield* real.stream(wt, args, options);
      } finally {
        end();
      }
    },
  };
  const gitDir = path.join(root, '.git');
  const worktree = { root, gitDir, commonDir: gitDir, partialClone: false };
  const listeners = new Set();
  const commits = createCommitInfoReader(runner);
  /** Written here, since an earlier checkout has no part for it. */
  const mails = async (wt, ids) => {
    const read = await commits.read(wt, ids);
    const infos = read.ok ? [...read.value] : [];
    return new Map(infos.map(([id, { authorMail }]) => [id, authorMail]));
  };
  const tracer = createPullTracer({
    ...{ runner, client: GITHUB, store: createMemoryCacheStore() },
    hosts: () => ({ enterpriseHosts: [], sshHostAliases: {} }),
    mayAsk: () => true,
    mailReader: () => mails,
    nowSeconds: () => Date.now() / 1000,
    onChange: (wt) => listeners.forEach((listener) => listener(wt)),
  });
  let number = 0;
  const host = createGraphHost(
    {
      ...{ runner, commits },
      nextNumber: () => (number += 1),
      watch: () => ({ check: async () => undefined, ...nothing }),
      pullRequests: {
        ...{ watch: tracer.watch, unwatch: tracer.unwatch, get: tracer.get },
        mayLookUp: () => true,
        onChange: (listener) => {
          listeners.add(listener);
          return { dispose: () => listeners.delete(listener) };
        },
      },
      actions: { lastRewrite: () => undefined },
      // The details open without what is told in them.
      commitPieces: {
        forget: () => undefined,
        open: () => ({ act: async () => undefined, ...nothing }),
      },
      store: { get: () => undefined, update: async () => undefined },
      filesView: () => ({ isList: false, isCompact: true }),
      repositories: async () => ({ worktrees: [worktree] }),
      window: {},
      nowSeconds: () => Date.now() / 1000,
    },
    post,
  );
  host.setVisible(true);
  const close = () => {
    host.close();
    tracer.dispose();
  };
  const seek = (commit) => host.seek(worktree, commit);
  const now = () => performance.now() - from;
  return { hear: host.hear, close, calls, now, seek };
}
