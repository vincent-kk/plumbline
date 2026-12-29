import * as fs from 'node:fs';
import { expect } from 'vitest';

/**
 * Waits until a write has a later time than the last change of a file. The clock of the files goes in steps on Windows, and two
 * writes within one step look alike in every time that is kept.
 * @param file - The file whose last change is to be over.
 * @param scratch - A path that nobody looks at, which is written again and again.
 */
export async function untilNextStep(
  file: string,
  scratch: string,
): Promise<void> {
  const { ctimeNs } = fs.statSync(file, { bigint: true });
  await expect
    .poll(() => {
      fs.writeFileSync(scratch, '');
      return fs.statSync(scratch, { bigint: true }).ctimeNs > ctimeNs;
    })
    .toBe(true);
}
