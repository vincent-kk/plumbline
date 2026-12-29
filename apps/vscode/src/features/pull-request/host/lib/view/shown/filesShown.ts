import type { ChangedFile } from '@plumbline/core/features/pull-request/diff';
import { hasText } from '#vscode/tools/revisions';
import type {
  Filter,
  OpenState,
} from '#vscode/features/pull-request/host/types/review';
import type {
  FileRow,
  ToPage,
} from '#vscode/features/pull-request/host/types/toPage';
import { filterShown } from './filterShown';
import { toldOf } from './toldOf';

const KINDS: Readonly<Record<ChangedFile['status'], FileRow['kind']>> = {
  ...{ added: 'A', deleted: 'D', modified: 'M', renamed: 'R', retyped: 'T' },
};

/**
 * Makes the files of all changes or of the commit that was picked. The paths are as they are, since a press names a file
 * by its path; the page draws each text by a function that shows what would hide or turn a part of it.
 * @param changed - The files whose tick fell because they changed since.
 * @returns Nothing while they are not known.
 */
export function filesShown(
  { judged, of, opened, problems }: OpenState,
  all: readonly Filter[],
  on: ReadonlySet<string>,
  changed: ReadonlySet<string>,
): Extract<ToPage, { kind: 'files' }> | undefined {
  const known = judged?.comparison.of === of ? judged : undefined;
  const filters = all.map(({ name }) =>
    filterShown(name, on.has(name), known?.applied.get(name)),
  );
  if (problems.files !== undefined) {
    const told = toldOf(problems.files);
    return {
      ...{ kind: 'files', of, head: '', filters, told },
      ...{ files: [], hidden: [] },
    };
  }
  if (known === undefined) {
    return undefined;
  }
  const threads = new Map<string, number>();
  opened?.threads.forEach(({ path }) =>
    threads.set(path, (threads.get(path) ?? 0) + 1),
  );
  const { files, head } = known.comparison;
  const visible = new Set(known.visible);
  return {
    ...{ kind: 'files', of, head, filters },
    files: files.map((file) => ({
      ...{ path: file.path, kind: KINDS[file.status] },
      ...(file.additions !== undefined && { added: file.additions }),
      ...(file.deletions !== undefined && { removed: file.deletions }),
      viewed: changed.has(file.path)
        ? 'dismissed'
        : (opened?.viewed.get(file.path) ?? 'unknown'),
      threads: threads.get(file.path) ?? 0,
      hasText: hasText(file),
    })),
    hidden: files.flatMap((file, at) => (visible.has(file) ? [] : [at])),
  };
}
