/** The priorities of blame work; a lower number starts first (card `bl-13`). */
export const BLAME_PRIORITY = {
  /** The active editor's document. */
  active: 0,
  /** A document shown in an editor. */
  visible: 1,
  /** A hidden document. */
  hidden: 2,
  /** Background work, which is never cancelled as piled up. */
  background: 3,
} as const;
