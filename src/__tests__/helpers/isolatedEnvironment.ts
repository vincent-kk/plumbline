/**
 * The environment a test passes to `createGitRunner`: the test process's own
 * variables, with the global and system git configuration switched off so the
 * machine's settings cannot reach a test. Hostile tests add their variables on top.
 *
 * @param extra - Variables to add or override.
 * @returns A new environment object.
 */
export function isolatedEnvironment(
  extra: Readonly<Record<string, string>> = {},
): Record<string, string | undefined> {
  return {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    ...extra,
  };
}
