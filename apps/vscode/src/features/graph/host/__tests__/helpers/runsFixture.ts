import { expect } from 'vitest';
import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { createReading } from '../../lib/reading/createReading';
import type { RunWord } from '../../lib/runs/askAboutRun';
import { createRuns } from '../../lib/runs/createRuns';
import type { HostMessage } from '../../types/hostMessage';
import type { PageChoices, PageInputs } from '../../types/pageInput';
import type { PageMessage } from '../../types/pageMessage';
import { everyRow } from './everyRow';
import { hostFixture } from './hostFixture';

type Of<K extends HostMessage['kind']> = Extract<HostMessage, { kind: K }>;
type Asked<K extends PageMessage['kind']> = Extract<PageMessage, { kind: K }>;

/** A page that shows a real repository, and the operations that it asks for. */
export async function runsFixture(repository: TestRepository) {
  const host = hostFixture();
  const worktree = repository.worktree();
  const said: HostMessage[] = [];
  const post = (message: HostMessage) => void said.push(message);
  const reading = createReading(
    ...([host.deps, worktree, everyRow(worktree)] as const),
    post,
  );
  reading.setVisible(true);
  await host.quiet();
  const { actions } = host.deps;
  /** What the previews of an operation wait for after they were read. */
  const slow = new Map<OperationName, Promise<void>>();
  const runs = createRuns({
    ...host.deps,
    actions: {
      ...actions,
      preview: async (wt, operation, input) => {
        const read = await actions.preview(wt, operation, input);
        await slow.get(operation);
        return read;
      },
    },
  });
  const told = () => {
    const { refs, remotes = [] } = reading.refs.told() ?? {};
    return {
      graph: reading.rows.shown(),
      refs: refs ?? { branches: [], remoteBranches: [], tags: [] },
      remotes,
    };
  };
  const open = () => runs.open(worktree, told, post);
  let page = open();
  let request = 0;
  const last = <K extends HostMessage['kind']>(kind: K) =>
    said.findLast((message): message is Of<K> => message.kind === kind);
  const saying = () => ({ token: 't', request: (request += 1) });
  /** Asks and gives what came for it, whatever that is. */
  const ask = async <N extends OperationName>(
    operation: N,
    input: PageInputs[N],
    graph = told().graph?.count ?? 0,
  ) => {
    const message = { ...saying(), kind: 'preview', graph, operation, input };
    await page.preview(message as Asked<'preview'>);
    return said.findLast((one) => 'request' in one && one.request === request);
  };
  /** Has a preview done, and gives the refusal or `done`. */
  const start = <N extends OperationName>(
    operation: N,
    preview: number,
    choice: PageChoices[N],
  ) => {
    const message = { ...saying(), kind: 'run', operation, preview, choice };
    page.run(message as Asked<'run'>);
    const answer = said.findLast(
      (one) => 'request' in one && one.request === request,
    );
    return answer?.kind === 'refused' ? answer.reason : answer?.kind;
  };
  const ended = async () => {
    await expect.poll(() => last('run-ended')).toBeDefined();
    return last('run-ended');
  };
  return {
    ...{ told, slow, host, said, last, ask, start, runs, reading },
    /** Names a commit as the page does. */
    row: (row: number) => ({
      row,
      commit: told().graph?.row(row)?.commit ?? '',
    }),
    /** Asks, agrees and waits for the end. */
    whole: async <N extends OperationName>(
      operation: N,
      input: PageInputs[N],
      choice: PageChoices[N],
    ) => {
      const answer = await ask(operation, input);
      if (answer?.kind !== 'preview' || !('preview' in answer)) {
        throw new Error(JSON.stringify(answer));
      }
      said.length = 0;
      const outcome = start(operation, answer.preview, choice);
      if (outcome !== 'done') {
        return outcome;
      }
      const end = await ended();
      await host.quiet();
      return end;
    },
    ended,
    about: async (kind: RunWord, run: number, step = 'local') => {
      await page.about({ ...saying(), kind, run, step } as Asked<'cancel'>);
      return said.at(-1);
    },
    closePage: () => page.close(),
    openPage: () => {
      said.length = 0;
      page = open();
      page.tellAgain();
    },
    dispose: () => reading.dispose(),
  };
}
