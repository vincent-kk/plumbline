import { SUBMODULE_MODE } from '../../constants/fileModes';
import type { ChangedFile } from '../../types/changedFile';

/** Tells whether both sides of a changed file have a text to open, as a submodule has not. */
export function hasText({
  oldMode,
  newMode,
}: Pick<ChangedFile, 'oldMode' | 'newMode'>): boolean {
  return ![oldMode, newMode].includes(SUBMODULE_MODE);
}
