import type { OpenState } from '../../types/review';
import { headName } from './headName';

/** Gives the `headName` of what is read now; nothing before its files are known. */
export const headNow = (state: OpenState | undefined): string | undefined =>
  state?.diff && headName(state, state.diff.facts.head);
