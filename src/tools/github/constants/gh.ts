/** The executable, looked up on `PATH`. */
export const GH_NAME = 'gh';

/** The variable in which a user names the `gh` executable. */
export const GH_PATH_VARIABLE = 'GH_PATH';

/** Keeps `gh` from sending data about its use, which would be ours and not the user's. */
export const GH_NO_TELEMETRY = { GH_TELEMETRY: 'false' } as const;

/** The token variables `gh` would prefer to the stored accounts (card `gh-5`). */
export const GH_TOKEN_VARIABLES: readonly string[] = [
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'GH_ENTERPRISE_TOKEN',
  'GITHUB_ENTERPRISE_TOKEN',
];

/**
 * Milliseconds that a lookup waits for `gh`. It takes less than one, unless it waits for the user at a dialog of
 * the keychain or hangs. A policy value without measurement.
 */
export const GH_WAIT_MS = 10_000;
