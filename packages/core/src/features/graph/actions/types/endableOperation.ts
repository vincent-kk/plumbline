import type { GraphOperation } from '#core/features/graph/data';

/** What git can be in the middle of and is ended here. Patches from mail and a bisect are ended in their terminal. */
export type EndableOperation = Exclude<GraphOperation, 'am' | 'bisect'>;
