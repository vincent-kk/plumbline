import type { ShardLimits } from '../../types/shardStore';

/** The sizes of the values kill-test writers store. */
export interface KillValues {
  /** Most values fall in this range of bytes. */
  readonly small: readonly [number, number];
  /** A share of values falls in this range instead. */
  readonly large?: readonly [number, number];
  /** The share of large values, from 0 to 1. */
  readonly largeShare?: number;
}

/** One worker's configuration, passed as its JSON argument. */
export interface KillWorkerConfig {
  readonly role: 'writer' | 'reader';
  readonly id: number;
  readonly folder: string;
  /** Where writers keep journals of committed records and readers their read logs. */
  readonly journals: string;
  readonly rollBytes: number;
  readonly values: KillValues;
  readonly limits: ShardLimits;
  /** Whether writers append through the appender and journal the shard, for eviction. */
  readonly evict: boolean;
  /** A writer's pause between records. */
  readonly writeEveryMs: number;
  /** How often each worker runs a maintenance pass. */
  readonly maintainEveryMs: number;
}

/** The namespace of kill-test entries. */
export const KILL_NAMESPACE = 'kill';
