// Vitest runs this before each file of tests (vitest.config.ts, "setupFiles"). Its configuration has a limit for `expect.poll` and
// none for `vi.waitFor`, which would give up after a second.
import { vi } from 'vitest';
import { TEST_LIMITS } from './limits';

const { waitFor } = vi;
vi.waitFor = (check, options = TEST_LIMITS.wait) => waitFor(check, options);
