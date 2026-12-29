import { isUncommitted } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import { lineOrigin } from '@plumbline/core/tools/blame-engine/history';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { ChangePlace } from '#vscode/tools/revisions';
import type { DocumentRecord } from '../../types/documentRecord';
import { resolveCommitLink } from './resolveCommitLink';
import { resolveTarget } from './resolveTarget';

/**
 * Finds the commit an action is about: the one a link names, whatever became of its line, or else
 * that of the line. The place is that of the line in the commit, or the present path of the file for another commit.
 * @returns `undefined` for a line without a commit, and where `resolveTarget` finds nothing.
 */
export function resolveCommit(
  records: ReadonlyMap<string, DocumentRecord>,
  args: unknown,
):
  | {
      readonly worktree: RepoWorktree;
      readonly commit: Sha;
      readonly place: ChangePlace;
    }
  | undefined {
  const link = resolveCommitLink(records, args);
  const target = resolveTarget(records, args);
  const commit = link?.commit ?? target?.group?.commit;
  const file = link?.file ?? target?.record.file;
  if (file === undefined || commit === undefined || isUncommitted(commit)) {
    return undefined;
  }
  const { path, line } =
    target?.group?.commit === commit
      ? lineOrigin(file.path, target.group, target.line + 1)
      : { path: file.path };
  const place = {
    path: Buffer.from(path).toString('utf8'),
    ...(line !== undefined && { line }),
  };
  return { worktree: file.worktree, commit, place };
}
