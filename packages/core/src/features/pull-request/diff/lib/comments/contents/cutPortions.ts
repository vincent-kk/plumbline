import type { ChangedFile } from '#core/features/pull-request/diff/types/pullDiff';

/** A file with the bytes of both of its sides. */
export interface SizedFile {
  readonly file: ChangedFile;
  readonly bytes: number;
}

/** How much one call of git reads. */
export interface PortionLimits {
  readonly files: number;
  readonly bytes: number;
  readonly pathLetters: number;
}

const lettersOf = ({ path, oldPath = '' }: ChangedFile) =>
  path.length + oldPath.length;

/**
 * Cuts files into portions in their order. One that is over a limit alone is a portion of its own.
 * @returns Portions of at least one file.
 */
export function cutPortions(
  files: readonly SizedFile[],
  limits: PortionLimits,
): readonly (readonly ChangedFile[])[] {
  const portions: ChangedFile[][] = [];
  let held = { bytes: 0, letters: 0 };
  for (const { file, bytes } of files) {
    const last = portions.at(-1);
    const next = {
      bytes: held.bytes + bytes,
      letters: held.letters + lettersOf(file),
    };
    const hasRoom =
      last !== undefined &&
      last.length < limits.files &&
      next.bytes <= limits.bytes &&
      next.letters <= limits.pathLetters;
    if (hasRoom) {
      last.push(file);
      held = next;
    } else {
      portions.push([file]);
      held = { bytes, letters: lettersOf(file) };
    }
  }
  return portions;
}
