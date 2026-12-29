import * as os from 'node:os';
import {
  createBlameEngine,
  createCommitInfoReader,
} from '@plumbline/core/tools/blame-engine';
import {
  openCacheStore,
  resolveCacheFolder,
} from '@plumbline/core/tools/cache-store';
import { createGitRunner, type Result } from '@plumbline/core/tools/git';
import { createGithubClient } from '@plumbline/core/tools/github';
import { createKeyMemory } from '@plumbline/core/tools/key-memory';
import { systemKind, usualPlaces } from '@plumbline/core/tools/platform';
import { createPullTracer } from '@plumbline/core/tools/pr-trace';
import { createRepoLocator } from '@plumbline/core/tools/repo';
import type { Session } from '../../types/session';
import type { Surroundings } from '../../types/surroundings';
import { failureOf } from '../failures/failureOf';
import { findServers } from '../servers/findServers';

/** The defaults of the extension. With others the two would have no entry of the cache in common. */
const BLAME_SETTINGS = { detectMovedLines: true, useIgnoreRevsFile: true };
/** The limits are settings of the extension, which are not known here: this program deletes nothing because of its own. */
const NO_LIMITS = { maxBytes: Infinity, maxIdleMs: Infinity };

/**
 * Opens what a command needs, once git is known to be usable.
 * @param isOffline - Whether GitHub is asked nothing.
 * @returns The session, or a sentence that says why there is none.
 */
export async function openSession(
  { connection, environment, home }: Surroundings,
  isOffline: boolean,
): Promise<Result<Session, string>> {
  const runner = createGitRunner({
    environment,
    processorCount: os.availableParallelism(),
  });
  const version = await runner.version();
  if (!version.ok) {
    return { ok: false, error: failureOf(version.error) };
  }
  const kind = systemKind();
  const store = openCacheStore({
    folder: resolveCacheFolder({ kind, env: environment, home }),
    limits: () => NO_LIMITS,
    log: () => undefined,
  });
  store.open();
  const client = createGithubClient({
    ...(connection ?? {
      gh: {
        environment,
        fixedPaths: usualPlaces('gh', { home, env: environment, kind }),
      },
    }),
    // VS Code's own sign-in exists only there.
    builtIn: {
      readSession: async () => undefined,
      enterpriseServers: () => [],
    },
    accountOf: () => undefined,
  });
  let enterpriseHosts: readonly string[] = [];
  const tracer = createPullTracer({
    ...{ runner, store, client },
    // The aliases of SSH are a setting of the extension, which is not known here.
    hosts: () => ({ enterpriseHosts, sshHostAliases: {} }),
    mayAsk: () => !isOffline,
    mailReader: () => undefined,
    nowSeconds: () => Date.now() / 1000,
    onChange: () => undefined,
  });
  // A lookup before that would miss what is stored.
  await store.ready;
  return {
    ok: true,
    value: {
      ...{ runner, tracer },
      locator: createRepoLocator(runner),
      engine: createBlameEngine({
        ...{ runner, store, keys: createKeyMemory(runner) },
        settings: () => BLAME_SETTINGS,
        defersPartialClones: false,
      }),
      commits: createCommitInfoReader(runner),
      learnServers: async (wt) => {
        enterpriseHosts = await findServers(
          { runner, store, client, isOffline },
          wt,
        );
      },
      close: () => {
        tracer.dispose();
        client.dispose();
        store.dispose();
      },
    },
  };
}
