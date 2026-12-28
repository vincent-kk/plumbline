import type { LOOKUP_DEPTH } from '../constants/traces';

/** How far the lookup of a commit goes. */
export type LookupDepth = (typeof LOOKUP_DEPTH)[keyof typeof LOOKUP_DEPTH];
