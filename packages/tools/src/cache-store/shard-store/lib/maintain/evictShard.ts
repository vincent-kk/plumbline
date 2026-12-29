import * as path from 'node:path';
import { SHARD_FILE_KIND } from '../../constants/fileNames';
import type { StoreState } from '../../types/shardStore';
import { shardFileName } from '../format/shardFileName';
import { forgetShard } from '../store/forgetShard';
import { removeFile } from './removeFile';

/**
 * Deletes a shard whole (card `cs-4`): its index file first, then the shard, so no
 * index file is left that names records of a shard still being read; then forgets it.
 * @returns Whether the shard file is gone.
 */
export function evictShard(state: StoreState, shard: number): boolean {
  removeFile(
    path.join(state.folder, shardFileName(shard, SHARD_FILE_KIND.index)),
  );
  const gone = removeFile(
    path.join(state.folder, shardFileName(shard, SHARD_FILE_KIND.shard)),
  );
  forgetShard(state, shard);
  return gone;
}
