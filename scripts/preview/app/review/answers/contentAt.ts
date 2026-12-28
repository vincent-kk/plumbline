import { parentOf } from '../data/ids';
import { PICTURED_DOORS } from '../data/picturedDoors';
import type { MadeUpFile } from '../madeUpPull';
import { PULLS } from '../pulls';

type Sided = readonly [side: 'before' | 'after', files: readonly MadeUpFile[]];

const SIDES = new Map<string, Sided>(
  [...Object.values(PULLS).flat(), PICTURED_DOORS].flatMap(
    ({ base, commits, files, head }) => [
      [base, ['before', files]] as const,
      [head, ['after', files]] as const,
      ...commits.flatMap((one) => [
        [parentOf(one.id), ['before', one.files]] as const,
        [one.id, ['after', one.files]] as const,
      ]),
    ],
  ),
);

/** Gives a file as a commit of a made-up pull request has it; nothing for any other commit. */
export function contentAt(
  commit: string,
  path: string,
): string | Uint8Array | undefined {
  const [side = 'after', files = []] = SIDES.get(commit) ?? [];
  const nameOf = ({ oldPath, path: now }: MadeUpFile) =>
    side === 'before' ? (oldPath ?? now) : now;
  return files.find((one) => nameOf(one) === path)?.[side];
}
