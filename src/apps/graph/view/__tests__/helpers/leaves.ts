/** Why a value inside of another one is not told, by its name and those around it. */
export const SILENT_LEAVES: Readonly<Record<string, string>> = {
  'abort.changes.untracked': 'the row of the changes above the graph tells it',
  'abort.changes.conflicted': 'a line above the graph tells it',
  'continue.changes.untracked':
    'the row of the changes above the graph tells it',
  'continue.changes.conflicted': 'a line above the graph tells it',
  'reset.changes.untracked': 'the row of the changes above the graph tells it',
  'reset.changes.conflicted': 'a line above the graph tells it',
  'head.kind': 'the graph marks where HEAD is',
  'head.commit': 'the graph marks where HEAD is',
  'others.after': 'the graph shows where the branch is',
  'rename-branch.upstream.commit': 'the remote branch stays where it is',
  'pull.from.commit': 'the graph shows where the remote branch is',
  'upstream.ref': 'the remote and its name there are told',
  'upstream.remoteRef': 'its name there is told',
  'from.ref': 'the remote and its name there are told',
  'from.remoteRef': 'its name there is told',
};

/** The other word where only certain ones are possible. */
const WORDS: Readonly<Record<string, string>> = {
  file: 'staged',
  pull: 'branch',
  updated: 'overwritten',
  overwritten: 'updated',
  'other-name': 'default-branch',
};

/** Another value of the same type. An id stays one. */
function another(value: unknown): unknown {
  if (typeof value === 'number') {
    return value + 5;
  }
  if (typeof value === 'boolean') {
    return !value;
  }
  const text = String(value);
  const word = WORDS[text];
  if (word !== undefined) {
    return word;
  }
  return /^[0-9a-f]{40}$/.test(text) ? 'e1'.repeat(20) : `${text}-other`;
}

/**
 * Gives a value once for each part of it that is no object itself, with that part changed. An object that
 * is changed as a whole hides that one of its parts is told nowhere.
 */
export function leavesOf(
  value: unknown,
  path: readonly string[] = [],
): { readonly path: string; readonly value: unknown }[] {
  if (typeof value !== 'object' || value === null) {
    return [{ path: path.join('.'), value: another(value) }];
  }
  if (Array.isArray(value)) {
    const [first, ...rest] = value;
    return first === undefined
      ? []
      : leavesOf(first, path).map((one) => ({
          ...one,
          value: [one.value, ...rest],
        }));
  }
  return Object.entries(value).flatMap(([key, part]) =>
    leavesOf(part, [...path, key]).map((one) => ({
      ...one,
      value: { ...value, [key]: one.value },
    })),
  );
}
