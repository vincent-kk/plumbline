import {
  GIT_SUBCOMMAND,
  type GitRunner,
  readBatch,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLOB_OBJECT_TYPE } from '#core/tools/blame-engine/constants/gitTexts';
import { planBatches } from './planBatches';

const SIZES = '--batch-check';
const CONTENTS = '--batch';

/**
 * Reads contents by their ids with as few calls of git as their size allows, one after the other. It fetches nothing.
 * @param limit - The most bytes that one call gives.
 * @param onContent - Called with each one that was read. One that is missing, larger or in a failed call is not told of.
 */
export async function readTogether(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  ids: readonly Sha[],
  limit: number,
  onContent: (id: Sha, content: Uint8Array) => void,
): Promise<void> {
  const ask = (form: string, asked: readonly Sha[]) =>
    runner.run(wt, [GIT_SUBCOMMAND.catFile, form], {
      stdin: Buffer.from(`${asked.join('\n')}\n`),
      background: true,
    });
  const checked = await ask(SIZES, ids);
  const sizes = checked.ok ? Buffer.from(checked.value).toString('latin1') : '';
  for (const batch of planBatches(sizes, limit)) {
    const read = await ask(CONTENTS, batch);
    for (const { content, id, type } of read.ok ? readBatch(read.value) : []) {
      if (type === BLOB_OBJECT_TYPE) {
        onContent(id, content);
      }
    }
  }
}
