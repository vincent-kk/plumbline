import type { PageRange } from '#vscode/tools/revisions/types/filePage';

/** Reads which files are open out of an address; `undefined` when they cannot be. */
export function readPageRange(value: unknown): PageRange | undefined {
  const { end, start, total } = { ...(value as Partial<PageRange> | null) };
  const isPlace = (one: unknown): one is number =>
    Number.isSafeInteger(one) && Number(one) >= 0;
  const isRange =
    isPlace(start) &&
    isPlace(end) &&
    isPlace(total) &&
    start < end &&
    end <= total;
  return isRange ? { start, end, total } : undefined;
}
