/** As git shortens an id in most repositories. */
const LENGTH = 7;

/** Writes the beginning of a commit's id, or of a content's, as every place that shows one does. */
export const shortId = (id: string): string => id.slice(0, LENGTH);
