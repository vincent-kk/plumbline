import type { DoneRewrite } from '../../types/graphActions';

/** Remembers the last rewrite of each repository by its common folder, as long as the window is open. */
export type RewriteMemory = Map<string, DoneRewrite>;
