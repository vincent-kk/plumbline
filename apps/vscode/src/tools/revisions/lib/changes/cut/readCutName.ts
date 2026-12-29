import type { PageRange } from '#vscode/tools/revisions/types/filePage';
import { readPageRange } from './readPageRange';

/** What the name of a comparison tells that lacks files. */
interface CutName {
  /** Any extension may make such a name, so the feature checks each part of this. */
  readonly told: Readonly<Record<string, unknown>>;
  readonly page: PageRange;
}

/**
 * Reads such a name.
 * @param scheme - That of the feature.
 * @param asked - What VS Code gives with a press of a button of a tab.
 * @returns `undefined` for another address, and for one that does not tell which files are open.
 */
export function readCutName(
  scheme: string,
  asked: unknown,
): CutName | undefined {
  if (
    typeof asked !== 'object' ||
    asked === null ||
    !('scheme' in asked && 'query' in asked) ||
    asked.scheme !== scheme
  ) {
    return undefined;
  }
  try {
    const told: unknown = JSON.parse(String(asked.query));
    if (typeof told !== 'object' || told === null || !('page' in told)) {
      return undefined;
    }
    const page = readPageRange(told.page);
    return page && { told: { ...told }, page };
  } catch {
    return undefined;
  }
}
