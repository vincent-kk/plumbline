/** The names of files that programs write, in the form of the user's rules. Their lines say little about a change. */
export const GENERATED_NAMES: readonly string[] = [
  ...['*.lock', '*-lock.json', '*-lock.yaml', 'bun.lockb', 'go.sum'],
  ...['npm-shrinkwrap.json', 'Package.resolved', '*.min.js', '*.min.css'],
  ...['*.map', '*.snap'],
];
