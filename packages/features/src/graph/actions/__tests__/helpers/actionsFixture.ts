import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import type { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { testWriter } from '@plumbline/tools/src/__tests__/helpers/testWriter';
import { createGraphActions } from '../../lib/createGraphActions';
import type { Preview } from '../../types/graphActions';
import type { OperationName, Operations } from '../../types/operations';

/** The operations over real git, with what most tests do with them. */
export function actionsFixture(
  repository: TestRepository,
  { worktree = repository.worktree(), runner = testRunner() } = {},
  environment: Record<string, string> = {},
) {
  const { writer } = testWriter(environment);
  /** Each hold that ended, with whether the views are told in any case. */
  const released: [string, boolean][] = [];
  const gate = {
    hold: (commonDir: string) => async (isChanged: boolean) => {
      released.push([commonDir, isChanged]);
    },
  };
  const actions = createGraphActions({
    ...{ runner, writer, gate },
  });
  /** Previews what must be possible. */
  const preview = async <N extends OperationName>(
    name: N,
    input: Operations[N]['input'],
  ): Promise<Preview<N>> => {
    const read = await actions.preview(worktree, name, input);
    if (!read.ok || read.value.kind === 'refused') {
      throw new Error(JSON.stringify(read));
    }
    return read.value;
  };
  return {
    ...{ actions, writer, worktree, preview, released },
    /** Previews what must not be possible, and gives the reason. */
    refusal: async <N extends OperationName>(
      name: N,
      input: Operations[N]['input'],
    ) => {
      const read = await actions.preview(worktree, name, input);
      return read.ok && read.value.kind === 'refused'
        ? read.value.reason
        : undefined;
    },
    /** Previews and runs at once. */
    run: async <N extends OperationName>(
      name: N,
      input: Operations[N]['input'],
      choice: Operations[N]['choice'] = {},
    ) => actions.run(await preview(name, input), choice).answer,
  };
}
