import type { ChangedFile } from '@plumbline/core/features/pull-request/diff';
import { comparisonOf } from '@plumbline/core/src/features/pull-request/diff/__tests__/helpers/comparisonOf';
import type { MadeUpFile } from '../madeUpPull';

const MODE = '100644';
/** What git writes for a side that has no file. */
const NO_MODE = '0'.repeat(6);
const NO_ID = '0'.repeat(40);

/** Counts the lines as git does, which counts none of a file that is no text. */
function linesOf({ after = '', before = '', path }: MadeUpFile) {
  if (typeof before !== 'string' || typeof after !== 'string') {
    return {};
  }
  const { changes } = comparisonOf(path, before, after);
  const sum = (side: 'base' | 'head') =>
    changes.reduce((all, one) => all + one[side].end - one[side].start, 0);
  return { additions: sum('head'), deletions: sum('base') };
}

/** Tells of a made-up file what git tells of a changed one. Its ids are made up too, and no content has them. */
export function changedFileOf(file: MadeUpFile): ChangedFile {
  const { after, before, newMode = MODE, oldPath, path } = file;
  const [isAdded, isDeleted] = [before === undefined, after === undefined];
  const status = isAdded
    ? 'added'
    : isDeleted
      ? 'deleted'
      : oldPath
        ? 'renamed'
        : 'modified';
  return {
    ...{ status, path, ...(oldPath && { oldPath }), ...linesOf(file) },
    ...{ oldMode: isAdded ? NO_MODE : MODE, oldId: NO_ID },
    ...{ newMode: isDeleted ? NO_MODE : newMode, newId: NO_ID },
    ...(!isAdded && { oldId: '0b'.repeat(20) }),
    ...(!isDeleted && { newId: '1b'.repeat(20) }),
  };
}
