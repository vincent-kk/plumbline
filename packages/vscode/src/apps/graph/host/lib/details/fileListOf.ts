import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import { hasText } from '#vscode/tools/revisions';
import { LIMITS } from '../../constants/limits';
import type { FileList } from '../../types/hostMessage';

/** Tells the page of changed files what it shows of them. */
export const fileListOf = ({
  files,
  parentIsMissing,
  total,
}: Pick<CommitFiles, 'files' | 'parentIsMissing' | 'total'>): FileList => ({
  files: files.slice(0, LIMITS.filesMax).map((file) => {
    const { additions, deletions, isUncounted, oldPath, path, status } = file;
    return {
      ...{ status, path, canCompare: hasText(file) },
      ...(oldPath !== undefined && { oldPath }),
      ...(additions !== undefined && { additions }),
      ...(deletions !== undefined && { deletions }),
      ...(isUncounted && { isUncounted }),
    };
  }),
  total,
  ...(parentIsMissing && { parentIsMissing }),
});
