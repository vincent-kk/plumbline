export { createMemoryCacheStore } from './lib/memory/createMemoryCacheStore';
export {
  createDiskCacheStore,
  resolveCacheFolder,
  type ShardLimits,
} from './shard-store';
export type { CacheStore } from './types/cacheStore';
