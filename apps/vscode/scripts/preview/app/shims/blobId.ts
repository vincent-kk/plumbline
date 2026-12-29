/**
 * Takes the place of `packages/core/src/tools/git/lib/objects/blobId.ts` in the preview's bundle: a browser has none of Node's
 * hashes. It gives the answer that the product's own gives for an id it knows no hash for, so that no file of the
 * preview's folder is taken for the one of a commit.
 */
export const blobId = (): undefined => undefined;
