/**
 * Tells why a version cannot be released yet, one sentence for each reason.
 * @param {{
 *   version: string, branch: string, changed: readonly string[], waiting: readonly string[],
 *   notes: string | undefined, isTagged: boolean, isBehind: boolean,
 * }} facts - `changed` are files that are not committed, `waiting` those of `.changeset/`.
 */
export function whyNot(facts) {
  const { version, branch, changed, waiting, notes, isTagged, isBehind } =
    facts;
  return [
    branch !== 'master' && `The branch is ${branch || 'none'}, not master.`,
    changed.length > 0 && `Not committed: ${changed.join(', ')}.`,
    waiting.length > 0 &&
      `Changes wait for a version: ${waiting.join(', ')}. Run \`pnpm run changeset:version\` and commit.`,
    isTagged &&
      `v${version} is on GitHub already. Raise the version with \`pnpm run changeset:version\` and commit.`,
    notes === undefined && `CHANGELOG.md has no text for ${version}.`,
    isBehind && 'GitHub has commits that are not here. Pull first.',
  ].filter(Boolean);
}
