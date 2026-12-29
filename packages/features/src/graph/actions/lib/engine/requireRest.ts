import type { CommonFacts } from '../../types/facts';
import { refuse } from './refuse';

/** Refuses what changes the files or `HEAD` while git is in the middle of something. */
export function requireRest({ operation }: CommonFacts): void {
  if (operation !== undefined) {
    refuse('operation-in-progress');
  }
}
