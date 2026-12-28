/** As `shortId` of `tools/commit-facts`, which builds on this module and so cannot be used here. */
const LENGTH = 7;

/** Shortens the id of a commit or a content for the name or the text of a document. */
export const shortName = (id: string): string => id.slice(0, LENGTH);
