import type { BlameAnswer } from '@plumbline/tools/blame-engine';
import { BLAME_PRIORITY } from '#vscode/features/blame/constants/blamePriority';
import type { StoreContext } from '../types/storeContext';
import { schedulerKeys } from '../utils/schedulerKeys';
import type { RefreshRun } from './refreshRun';

/**
 * Runs the marks of a streamed answer in the background and keeps the marked answer
 * while the streamed one is still the record's.
 * @param context - The store's wiring.
 * @param run - The refresh that got the answer; its running blame ends with the marks run.
 * @param streamed - The settled answer whose marks are still to be stored.
 */
export function storeMarks(
  context: StoreContext,
  run: RefreshRun,
  streamed: BlameAnswer,
): void {
  const { deps, scheduler, onChange } = context;
  const { document, key, record, file, at, current, blamed, engine } = run;
  void scheduler
    .run(schedulerKeys.marks(key), BLAME_PRIORITY.background, (signal) =>
      // It reads the history once more, which can go further back by now.
      Promise.all([
        engine.blameWithMarks(file.worktree, file.path, at, signal),
        deps.readCutCommits(file.worktree),
      ]),
    )
    .catch(() => undefined)
    .then((ran) => {
      const [marked, cut] = ran ?? [];
      if (marked?.ok && current() && record.answer === streamed) {
        record.answer = marked.value;
        record.cut = cut;
        onChange(document);
      }
    })
    .finally(blamed);
}
