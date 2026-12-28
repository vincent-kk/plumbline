/**
 * GitHub sets this variable. Its machines are slow, those with Windows most of all, and at times each start of a program takes a
 * multiple of its usual time.
 */
const isOnGithub = process.env.CI !== undefined;

/**
 * How long tests may take and wait, in milliseconds. A limit costs nothing where a test passes, so it is far above what a slow
 * machine needs. On a developer's machine that of a test is below the 30 s after which a request gives up by itself, so that one
 * that hangs fails there.
 */
export const TEST_LIMITS = isOnGithub
  ? { test: 60_000, wait: 30_000 }
  : { test: 20_000, wait: 10_000 };
