import {
  contentBytes,
  type BlameEngine,
} from '@plumbline/core/tools/blame-engine';
import type { StoreContext } from '../types/storeContext';
import type { RefreshRun } from '../refresh/refreshRun';
import { priorityFor } from '../utils/editorPriority';

/**
 * Blames the text of a document of the index, as an unsaved text is.
 * @param context - The store's wiring.
 * @param run - The refresh that the blame belongs to.
 * @param replaced - Aborts when the refresh is replaced, which cancels the blame.
 * @returns The engine's answer; nothing when it was cancelled, or the document has an encoding whose bytes are not known.
 */
export async function blameIndexText(
  { deps, scheduler }: Pick<StoreContext, 'deps' | 'scheduler'>,
  { document, file, key }: RefreshRun,
  replaced: AbortSignal,
): Promise<Awaited<ReturnType<BlameEngine['blameContents']>> | undefined> {
  const bytes = contentBytes(document.getText(), document.encoding);
  if (bytes === undefined) {
    return undefined;
  }
  const cancel = () => scheduler.cancel(key);
  replaced.addEventListener('abort', cancel);
  return scheduler
    .run(key, priorityFor(document), (signal) =>
      deps.engine.blameContents(file.worktree, file.path, bytes, signal),
    )
    .finally(() => replaced.removeEventListener('abort', cancel));
}
