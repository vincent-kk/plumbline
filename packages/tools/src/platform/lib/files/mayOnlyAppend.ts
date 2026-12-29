import type { SystemKind } from '../../types/systemKind';

/**
 * Tells whether a file that takes the output of several programs may be open for appending alone, and can then be cut while they
 * write.
 * @returns False on Windows. The shell of Git for Windows takes such a file for one that it cannot write into, and all that a hook
 *   says is lost. One that is open for writing anywhere has one place for all who got it from the same opening, so they do not
 *   write over each other. Cutting it would leave zeros before that place.
 */
export const mayOnlyAppend = (kind: SystemKind): boolean => kind !== 'windows';
