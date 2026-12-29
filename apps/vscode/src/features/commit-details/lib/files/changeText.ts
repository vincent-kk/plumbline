import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import { cleanText } from '@plumbline/core/tools/safe-text';
import { hasText } from '#vscode/tools/revisions';
import { SIDE_BAR } from '../../constants/presentation';

/** Tells how many lines changed, or why there are none to count; nothing when they were not counted. */
const amountOf = (file: CommitFile) => {
  const { binary, submodule } = SIDE_BAR.changedFiles;
  const { additions, deletions, isUncounted } = file;
  return !hasText(file)
    ? submodule
    : isUncounted
      ? ''
      : additions === undefined
        ? binary
        : `+${additions} −${deletions ?? 0}`;
};

/** What stands behind the name of a changed file: its amount, and the path that it had before. */
export function changeText(file: CommitFile): string {
  const { oldPath } = file;
  const before =
    oldPath === undefined
      ? []
      : [SIDE_BAR.changedFiles.from, cleanText(oldPath)];
  return [amountOf(file), ...before].join(' ');
}
