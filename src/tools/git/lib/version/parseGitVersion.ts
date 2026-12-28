/** A git release number. */
export interface GitVersion {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

/**
 * Reads the release number from `git version` output, such as
 * `git version 2.56.1` or `git version 2.39.5 (Apple Git-154)`.
 *
 * @param output - The command's standard output.
 * @returns The version, or `undefined` when the output has no `git version X.Y[.Z]`.
 */
export function parseGitVersion(output: string): GitVersion | undefined {
  const match = /^git version (\d+)\.(\d+)(?:\.(\d+))?/m.exec(output);
  if (match === null) {
    return undefined;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] ?? 0),
  };
}
