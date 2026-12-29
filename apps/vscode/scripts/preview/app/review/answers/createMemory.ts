import type {
  UnsentFiles,
  UnsentOperation,
} from '#vscode/features/pull-request/host/types/unsent';

/**
 * Keeps what is not sent until the scene ends, in place of the files of the product.
 * @param before - Gives what the user did with a pull request before, by its number.
 */
export function createMemory(
  before: (number: number) => readonly UnsentOperation[],
): UnsentFiles {
  const all = new Map<string, readonly unknown[]>();
  return {
    read: async (owner) => [
      ...before(owner.number),
      ...(all.get(JSON.stringify(owner)) ?? []),
    ],
    append: async (owner, more) => {
      const key = JSON.stringify(owner);
      all.set(key, [...(all.get(key) ?? []), ...more]);
    },
    // No scene lasts for a day.
    ...{
      removeOld: async () => undefined,
      removeAllOld: async () => undefined,
    },
  };
}
