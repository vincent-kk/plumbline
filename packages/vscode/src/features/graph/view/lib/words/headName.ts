import type { GraphHead } from '@plumbline/core/features/graph/data';
import { named } from './named';

/** Names the current branch, or `HEAD` when it is on none. */
export const headName = (head: GraphHead): string =>
  head.kind === 'detached' ? 'HEAD' : named(head.name);
