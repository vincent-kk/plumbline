import type { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import type { GitRunner } from '@plumbline/core/tools/git';
import { createGraphHost } from '../../lib/createGraphHost';
import type { HostMessage } from '../../types/hostMessage';
import { hostFixture } from './hostFixture';

type Of<K extends HostMessage['kind']> = Extract<HostMessage, { kind: K }>;

/** A page over some repositories, the first of which it shows; it says what the test says. */
export async function pageFixture(
  repositories: readonly TestRepository[],
  runner?: GitRunner,
) {
  const host = hostFixture(runner);
  host.vscode.repositories = repositories.map((one) => one.worktree());
  const said: HostMessage[] = [];
  /** The graph that the page shows. */
  let count = 0;
  const graph = createGraphHost(host.deps, (message) => {
    count = message.kind === 'place' ? message.graph : count;
    said.push(message);
  });
  let request = 0;
  const last = <K extends HostMessage['kind']>(kind: K) =>
    said.findLast((message): message is Of<K> => message.kind === kind);
  let token = '';
  /** Says something with the token of the page, and gives what is told for it, but for the rest. */
  const say = async (kind: string, more: object = {}) => {
    request += 1;
    const own = request;
    graph.hear({ token, request, graph: count, kind, ...more });
    await host.quiet();
    // A `form` says which request it comes from, and `done` is the answer to that.
    const answer = said.findLast(
      (one) => 'request' in one && one.request === own && one.kind !== 'form',
    );
    return answer?.kind === 'refused' ? answer.reason : answer?.kind;
  };
  /** The page can hear, as at first or after VS Code made it anew. */
  const ready = async () => {
    graph.hear({ kind: 'ready' });
    await host.quiet();
    token = last('opened')?.token ?? '';
  };
  graph.setVisible(true);
  await ready();
  return {
    ...{ host, graph, said, last, say, ready },
    /** The kinds of what was told, each once, since the last time. */
    kinds: () =>
      [...new Set(said.splice(0).map(({ kind }) => kind))].toSorted(),
    /** Says with another token what is given. */
    setToken: (next: string) => (token = next),
    token: () => token,
  };
}
