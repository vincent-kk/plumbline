import { GitRunError, type GitError, type Result } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { Refusal } from '../types/answer';
import type { GraphActions, Preview } from '../types/graphActions';
import type { OperationSpec } from '../types/operationSpec';
import type { OperationName, Operations } from '../types/operations';
import { createRunning } from './engine/createRunning';
import { readFacts } from './engine/readFacts';
import { Refused } from './engine/refuse';
import { runOperation, type OperationDeps } from './engine/runOperation';
import { createFactReader } from './facts/createFactReader';
import { createIssuer } from './issue/createIssuer';
import { createSpecs } from './operations/createSpecs';
import { isAsLeft } from './rewrite/isAsLeft';
import type { RewriteMemory } from './rewrite/rewriteMemory';

/** Creates what changes repositories for the graph. */
export function createGraphActions(deps: OperationDeps): GraphActions {
  const previews = createIssuer();
  const rewrites: RewriteMemory = new Map();
  const specs = createSpecs(rewrites);
  const specOf = <N extends OperationName>(name: N): OperationSpec<N> => {
    if (!Object.hasOwn(specs, name)) {
      throw new TypeError('not an operation');
    }
    return specs[name];
  };
  return {
    preview: async <N extends OperationName>(
      worktree: RepoWorktree,
      operation: N,
      input: Operations[N]['input'],
      signal?: AbortSignal,
    ): Promise<Result<Preview<N> | Refusal, GitError>> => {
      const read = createFactReader(deps.runner, worktree, signal);
      try {
        const facts = await readFacts(specOf(operation), read, input);
        const about = { operation, worktree, input, facts };
        const value = previews.issue<Preview<N>>({ kind: 'preview', ...about });
        return { ok: true, value };
      } catch (error) {
        if (error instanceof Refused) {
          return { ok: true, value: error.refusal };
        }
        if (error instanceof GitRunError) {
          return { ok: false, error: error.error };
        }
        throw error;
      }
    },
    run: (preview, choice) => {
      previews.redeem(preview);
      const control = createRunning();
      const spec = specOf(preview.operation);
      const answer = runOperation(
        ...([deps, spec, preview, choice, control] as const),
      );
      return { ...control.controls, answer };
    },
    lastRewrite: ({ commonDir }, head) => {
      const last = rewrites.get(commonDir);
      return last && isAsLeft(last, head) ? last : undefined;
    },
  };
}
