import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import { COMMIT_ACTS, FILE_KIND } from '#vscode/tools/commit-facts';
import { SIDE_BAR } from '../../constants/presentation';
import type { ShownCommit } from '../../types/detailsModel';

/** Tells how many files a commit changed, by kind where all of them are known. */
export function countFiles({
  files,
  total,
  parentIsMissing,
}: CommitFiles): ShownCommit['files'] {
  if (parentIsMissing) {
    const { parentMissing: text } = COMMIT_ACTS.commitFiles;
    return { note: { icon: SIDE_BAR.cutIcon, text } };
  }
  if (files.length < total) {
    return { total };
  }
  const byKind = { A: 0, M: 0, R: 0, D: 0 };
  files.forEach(({ status }) => (byKind[FILE_KIND[status]] += 1));
  return { byKind };
}
