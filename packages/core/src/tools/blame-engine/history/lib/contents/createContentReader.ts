import type { GitRunner, Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { CONTENT_BATCH_BYTES } from '../../constants/contentBatch';
import { readTogether } from './readTogether';

/** Gives a content; nothing when it has to be read alone. */
export type ReadContent = (
  wt: RepoWorktree,
  id: Sha,
) => Promise<Uint8Array | undefined>;

/** What was asked for in one repository and not read yet. */
interface Waiting {
  readonly wt: RepoWorktree;
  readonly asked: Map<Sha, ((content?: Uint8Array) => void)[]>;
}

/**
 * Creates a reader that puts together what is asked for at once, as VS Code asks for the documents of a comparison of many
 * files: a start of git for each would take most of the time. What is asked for in one turn goes together, and what comes while
 * git runs goes with the next call.
 * @param limit - The most bytes that one call gives.
 */
export function createContentReader(
  runner: Pick<GitRunner, 'run'>,
  limit = CONTENT_BATCH_BYTES,
): ReadContent {
  const repositories = new Map<string, Waiting>();
  const work = async (key: string, { asked, wt }: Waiting) => {
    await new Promise(setImmediate);
    while (asked.size > 0) {
      const now = new Map(asked);
      asked.clear();
      const answer = (id: Sha, content?: Uint8Array) => {
        now.get(id)?.forEach((give) => give(content));
        now.delete(id);
      };
      // A single one gains nothing by a call for its size.
      if (now.size > 1) {
        const ids = [...now.keys()];
        // Whoever waits for one that was not read reads it alone, and hears why it fails.
        await readTogether(runner, wt, ids, limit, answer).catch(
          () => undefined,
        );
      }
      [...now.keys()].forEach((id) => answer(id));
    }
    repositories.delete(key);
  };
  return (wt, id) =>
    new Promise((give) => {
      const waiting = repositories.get(wt.commonDir) ?? {
        wt,
        asked: new Map(),
      };
      waiting.asked.set(id, [...(waiting.asked.get(id) ?? []), give]);
      if (!repositories.has(wt.commonDir)) {
        repositories.set(wt.commonDir, waiting);
        void work(wt.commonDir, waiting);
      }
    });
}
