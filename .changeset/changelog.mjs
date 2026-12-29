// Loaded by `changeset version`: `changelog` in config.json names this file. The usual one puts the id of a commit before each
// entry, which tells a user of the extension nothing.

/** Gives the entry of a change: its text as it was written, as one point of the list. */
const getReleaseLine = async ({ summary }) =>
  `- ${summary
    .trim()
    .split('\n')
    .map((line, at) => (at > 0 && line ? `  ${line}` : line))
    .join('\n')}`;

/** What is in `packages` goes into the products and is never released, so no package of ours can change below another one. */
const getDependencyReleaseLine = async () => '';

export default { getReleaseLine, getDependencyReleaseLine };
