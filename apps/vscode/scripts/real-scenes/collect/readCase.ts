import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  createBlameEngine,
  createCommitInfoReader,
  type BlameGroup,
} from '@plumbline/core/tools/blame-engine';
import {
  readCommitBody,
  readLineDiff,
  resolveCommitId,
} from '@plumbline/core/tools/blame-engine/history';
import { lineOrigin } from '@plumbline/core/src/tools/blame-engine/history/lib/lineOrigin';
import { namedCommitIds } from '#vscode/tools/commit-facts/lib/message/namedCommitIds';
import { createPullTracer } from '@plumbline/core/tools/pr-trace';
import { createMemoryCacheStore } from '@plumbline/core/src/tools/cache-store/lib/memory/createMemoryCacheStore';
import type {
  GitError,
  GitRunner,
  Result,
  Sha,
} from '@plumbline/core/tools/git';
import { createKeyMemory } from '@plumbline/core/tools/key-memory';
import { createRepoLocator, readHead } from '@plumbline/core/tools/repo';
import { COMMIT_READS } from '#vscode/tools/commit-facts/constants/commitReads';
import type { RealCase } from '../types/realCase';

/** No request and no change for so long means that the lookups have ended. */
const QUIET_MS = 400;
const LOOKUP_MS = 60_000;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const valueOf = <T>(result: Result<T, GitError>): T => {
  if (!result.ok) {
    throw new Error(`a read failed: ${result.error.kind}`);
  }
  return result.value;
};

/** Chooses the line of a file that the scene is about, by the groups of its blame. */
export type ChooseGroup = (
  groups: readonly BlameGroup[],
  head: Sha,
) => BlameGroup | undefined;

/** Finds the pull request of a commit as the extension does, with nothing remembered. */
async function traceOf(
  { client, runner }: CaseTools,
  wt: RealCase['worktree'],
  commit: Sha,
  email: string,
) {
  let last = Date.now();
  let running = 0;
  const heard =
    <A extends unknown[], T>(ask: (...args: A) => Promise<T>) =>
    async (...args: A) => {
      running += 1;
      try {
        return await ask(...args);
      } finally {
        running -= 1;
        last = Date.now();
      }
    };
  const tracer = createPullTracer({
    runner,
    store: createMemoryCacheStore(),
    client: {
      pullsOfCommit: heard(client.pullsOfCommit),
      pullsOfCommits: heard(client.pullsOfCommits),
      pullsByNumber: heard(client.pullsByNumber),
    },
    hosts: () => ({ enterpriseHosts: [], sshHostAliases: {} }),
    mayAsk: () => true,
    mailReader: () => async () => new Map([[commit, email]]),
    nowSeconds: () => Date.now() / 1000,
    onChange: () => (last = Date.now()),
  });
  const end = Date.now() + LOOKUP_MS;
  tracer.watch('scene', wt, [commit]);
  const isLooking = () =>
    running > 0 ||
    Date.now() - last < QUIET_MS ||
    tracer.get(wt, commit)?.circumstance === 'looking-up';
  while (isLooking() && Date.now() < end) {
    await pause(50);
  }
  const trace = tracer.get(wt, commit);
  const hasPicture = tracer.picture(wt, commit) !== undefined;
  tracer.dispose();
  return { trace, hasPicture };
}

/** What a case is read with. */
export interface CaseTools {
  readonly runner: GitRunner;
  readonly client: Parameters<typeof createPullTracer>[0]['client'];
}

/**
 * Reads what the extension would tell of one line of a file that is checked out.
 * @returns The case without its title and kind, or `undefined` when no line suits.
 */
export async function readCase(
  tools: CaseTools,
  root: string,
  file: string,
  choose: ChooseGroup,
): Promise<Omit<RealCase, 'title' | 'kind'> | undefined> {
  const { runner } = tools;
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  const located = valueOf(
    await createRepoLocator(runner).locate(path.join(root, file)),
  );
  const head = valueOf(await readHead(runner, { root }));
  if (located === undefined || head === undefined) {
    return undefined;
  }
  const { worktree, path: bytes } = located;
  const engine = createBlameEngine({
    ...{ runner, keys: createKeyMemory(runner) },
    store: createMemoryCacheStore(),
    settings: () => ({ detectMovedLines: true, useIgnoreRevsFile: true }),
  });
  const blamed = await engine.blameFile(worktree, bytes, head);
  const group = blamed.ok ? choose(blamed.value.blame.groups, head) : undefined;
  if (!blamed.ok || group === undefined) {
    return undefined;
  }
  const lines = text.split('\n');
  const own = Array.from(
    { length: group.count },
    (_, at) => group.finalLine + at,
  );
  const line = own.find((one) => lines[one - 1]?.trim());
  // The extension has no hover on a blank line.
  if (line === undefined) {
    return undefined;
  }
  const { commit } = group;
  const commits = [
    ...new Set(blamed.value.blame.groups.map((one) => one.commit)),
  ];
  const infos = valueOf(
    await createCommitInfoReader(runner).read(worktree, commits),
  );
  const message = valueOf(await readCommitBody(runner, worktree, commit));
  const named: [string, Sha][] = [];
  for (const id of namedCommitIds(message, COMMIT_READS.namedIdsMax)) {
    const full = valueOf(await resolveCommitId(runner, worktree, id));
    if (full !== undefined) {
      named.push([id, full]);
    }
  }
  const change =
    group.boundary === true
      ? undefined
      : valueOf(
          await readLineDiff(
            runner,
            worktree,
            lineOrigin(bytes, group, line),
            {},
          ),
        );
  const email = infos.get(commit)?.authorMail ?? '';
  return {
    ...{ worktree, head, path: file, text, line, commit, message, named },
    ...{ answer: blamed.value, infos: [...infos] },
    ...(change && { change }),
    ...(await traceOf(tools, worktree, commit, email)),
  };
}
