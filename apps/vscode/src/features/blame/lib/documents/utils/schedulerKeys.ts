/** The scheduler key suffixes of a document's work beside its blame. */
const KEY_SUFFIX = {
  marks: 'marks',
  recheck: 'recheck',
  contents: 'contents',
} as const;

/** The scheduler keys of a document's work beside its blame, built from its key. */
export const schedulerKeys = {
  /** The scheduler key of a document's marks run (card `bl-7`). */
  marks: (key: string) => `${key}\0${KEY_SUFFIX.marks}`,
  /** The scheduler key of a document's recheck (card `km-3`). */
  recheck: (key: string) => `${key}\0${KEY_SUFFIX.recheck}`,
  /** The scheduler key of a document's unsaved text blame (card `bl-11`). */
  contents: (key: string) => `${key}\0${KEY_SUFFIX.contents}`,
  /** The document key of any of its scheduler keys. */
  documentOf: (key: string) => key.replace(/\0.*$/, ''),
};
