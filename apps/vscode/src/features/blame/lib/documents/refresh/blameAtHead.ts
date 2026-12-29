import { POLICY } from '#vscode/features/blame/constants/policy';
import type { BlameDependencies } from '#vscode/features/blame/types/blameDependencies';
import type { StoreContext } from '../types/storeContext';
import { priorityFor } from '../utils/editorPriority';
import { fitsDocument } from '../utils/fitsDocument';
import type { RefreshRun } from './refreshRun';

/**
 * Runs the refresh's scheduled, streamed blame, drawing its progress once the refresh is slow.
 * @param context - The store's wiring.
 * @param run - The refresh the blame belongs to.
 * @param replaced - Aborts when the refresh is replaced, which cancels the blame.
 * @returns The engine's answer, or `undefined` when the blame was cancelled; rejects
 *   with the blame's error.
 */
export async function blameAtHead(
  context: StoreContext,
  run: RefreshRun,
  replaced: AbortSignal,
): Promise<
  Awaited<ReturnType<BlameDependencies['engine']['blameFile']>> | undefined
> {
  const { scheduler, onChange } = context;
  const { document, key, record, file, at, current, blamed, engine } = run;
  record.arrived = [];
  let renderedAt = 0;
  const cancel = () => scheduler.cancel(key);
  replaced.addEventListener('abort', cancel);
  const answer = await scheduler
    .run(key, priorityFor(document), (signal) =>
      engine.blameFile(
        file.worktree,
        file.path,
        at,
        signal,
        (groups, lineCount) => {
          if (!current() || !fitsDocument(lineCount, document)) {
            return;
          }
          for (const group of groups) {
            record.arrived?.push(group);
          }
          record.arrivedLineCount = lineCount;
          const now = performance.now();
          if (
            now - (record.requestedAt ?? now) >= POLICY.slowAfterMs &&
            now - renderedAt >= POLICY.progressRenderMs
          ) {
            renderedAt = now;
            onChange(document);
          }
        },
      ),
    )
    .catch((error: unknown) => {
      blamed();
      throw error;
    })
    .finally(() => replaced.removeEventListener('abort', cancel));
  return answer;
}
