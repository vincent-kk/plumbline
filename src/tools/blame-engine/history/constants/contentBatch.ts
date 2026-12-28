/**
 * The bytes of contents that one call of git gives at most. They are in memory twice for a moment, as what git printed and as
 * texts. A larger content is read alone.
 */
export const CONTENT_BATCH_BYTES = 16 * 1024 * 1024;
