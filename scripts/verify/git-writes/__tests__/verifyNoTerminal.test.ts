import { describe, expect } from 'vitest';
import { inTerminal } from '@tests/helpers/inTerminal';
import { needs } from '@tests/helpers/needs';

describe('writes started from a terminal', () => {
  needs('terminal').it(
    'do not wait for it',
    () => {
      const entry = 'scripts/verify/git-writes/verifyNoTerminal.ts';
      const { stdout } = inTerminal(
        ...[process.execPath, 'scripts/measure/runMeasure.mjs', entry],
      );
      expect(stdout).toContain('NO_WRITE_WAITS cases=4');
    },
    180_000,
  );
});
