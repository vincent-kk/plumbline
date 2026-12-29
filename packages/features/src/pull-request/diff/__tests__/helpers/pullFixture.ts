import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import type { GitRunner } from '@plumbline/tools/git';
import type { PullFacts } from '@plumbline/tools/github';
import { openPullDiff } from '../../lib/openPullDiff';

/** The numbers GitHub would give for the work of `pullFixture`. */
export const WORK = { files: 2, additions: 3, deletions: 1 };

/** Commits `count` lines to a new file. */
const addFile = (repository: TestRepository, name: string, count: number) => {
  repository.write(name, 'x\n'.repeat(count));
  return repository.commit(name);
};

/**
 * Makes a server and a clone of its first commit. The branch `work` then adds a file of two
 * lines and changes one line, and `main` gets a file the pull request must not show.
 * @param options - More options of `git clone`.
 */
export function pullFixture(options: readonly string[] = []) {
  const server = TestRepository.create();
  server.write('a.txt', '1\n2\n3\n');
  const start = server.commit('Base');
  server.run(['config', 'uploadpack.allowFilter', 'true']);
  const url = `file://${server.root}`;
  server.run(['clone', '-q', ...options, url, server.sibling('clone')]);
  const clone = server.adopt('clone');
  server.run(['checkout', '-q', '-b', 'work']);
  const first = addFile(server, 'n.txt', 2);
  server.write('a.txt', '1\ntwo\n3\n');
  const head = server.commit('Change');
  server.run(['checkout', '-q', 'main']);
  const main = addFile(server, 'foreign.txt', 4);
  const facts = (extra: Partial<PullFacts> = {}): PullFacts => ({
    number: 7,
    title: 'Work',
    state: 'open',
    base: { name: 'main', commit: main },
    head,
    ...WORK,
    ...extra,
  });
  const pull = {
    wt: { root: clone.root },
    remote: 'origin',
    repository: {
      kind: 'github' as const,
      host: 'github.com',
      owner: 'o',
      repo: 'r',
    },
    number: 7,
  };
  return {
    server,
    clone,
    start,
    first,
    head,
    main,
    addFile,
    facts,
    /**
     * Lets `main` and `work` merge each other, so that both have two common commits, then adds a
     * file to `work`. The counts are the same from either.
     */
    crissCross: () => {
      server.run(['checkout', '-q', 'work']);
      server.run(['merge', '-q', '--no-edit', main]);
      server.run(['checkout', '-q', 'main']);
      server.run(['merge', '-q', '--no-ff', '--no-edit', head]);
      const base = { name: 'main', commit: server.head() };
      server.run(['checkout', '-q', 'work']);
      return facts({ base, head: addFile(server, 'last.txt', 1) });
    },
    pull,
    /** Opens the pull request in the clone; each call gives the next of `answers`. */
    open: async (
      answers: readonly PullFacts[],
      runner: GitRunner = testRunner(),
      signal?: AbortSignal,
    ) => {
      const counted = countingRunner(runner);
      const shown: PullFacts[] = [];
      let asked = 0;
      const opened = await openPullDiff(
        counted.runner,
        () => Promise.resolve({ ok: true, value: answers[asked++] }),
        pull,
        (given) => shown.push(given),
        signal,
      );
      const fetches = counted.calls
        .filter(([, subcommand]) => subcommand === 'fetch')
        .map((call) => call.slice(call.indexOf('--') + 1));
      return { opened, fetches, shown, asked };
    },
    dispose: () => server.dispose(),
  };
}
