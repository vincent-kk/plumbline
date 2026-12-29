import { LIMITS } from '../../constants/limits';
import { listOf, text, whole } from '#vscode/tools/page-messages';

/** The fields that several messages have. Whether what they name is shown is for others to tell. */
export const FIELD = {
  row: whole(),
  rows: listOf(whole(), LIMITS.rowsNamedMax),
  /** A number that the host gave: of a graph, a preview, a run or a list. */
  given: whole(),
  /** A place in a list. */
  place: whole(),
  ref: text(LIMITS.refMax),
  refs: listOf(text(LIMITS.refMax), LIMITS.refsNamedMax),
  name: text(LIMITS.nameMax),
  message: text(LIMITS.messageMax),
  /** An id, which is only compared. */
  id: text(64),
} as const;

/**
 * The fields of every message but the first. The token is no longer than those that are given; whether
 * it is the right one is for others to tell.
 */
export const SAID = { token: text(100), request: whole() } as const;
