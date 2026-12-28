import { BLAME_PRIORITY } from '../../constants/blamePriority';
import type { BlamePriority } from '../schedule/createBlameScheduler';

/**
 * Maps a document's state to the priority of its blame work.
 * @param isActive Whether the document is the active editor's.
 * @param isVisible Whether the document is shown in any editor.
 * @returns 0 for the active document, 1 for a visible one, 2 for a hidden one.
 */
export function priorityOf(
  isActive: boolean,
  isVisible: boolean,
): BlamePriority {
  if (isActive) {
    return BLAME_PRIORITY.active;
  }
  return isVisible ? BLAME_PRIORITY.visible : BLAME_PRIORITY.hidden;
}
