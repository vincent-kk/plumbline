import type { POLICY } from '../../constants/policy';

/**
 * Has a hover wait for as long as git takes. It leaves out what comes too late, and in a test with real git a slow machine would decide
 * what is in it. How long it waits otherwise is held in `hoverTime.test.ts`.
 */
export const patientPolicy = (actual: { POLICY: typeof POLICY }) => ({
  POLICY: { ...actual.POLICY, hoverAnswerMs: 60_000, hoverLocalReadMs: 60_000 },
});
