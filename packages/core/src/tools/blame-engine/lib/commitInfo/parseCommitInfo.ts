import { readRecords, type Sha } from '#core/tools/git';
import { COMMIT_FIELDS_COUNT } from '../../constants/gitTexts';
import type { CommitInfo } from '../../types/fileBlame';

/**
 * Reads the output of `log -z` in `COMMIT_FIELDS_FORMAT`.
 * @returns The commits by id; a record with fewer fields is dropped.
 */
export function parseCommitInfo(output: Uint8Array): Map<Sha, CommitInfo> {
  const commits = new Map<Sha, CommitInfo>();
  for (const record of readRecords(output, COMMIT_FIELDS_COUNT)) {
    const [
      commit = '',
      authorName = '',
      authorMail = '',
      authorTime = '',
      summary = '',
    ] = record;
    commits.set(commit.replace(/^\n/, ''), {
      authorName,
      authorMail,
      authorTime: Number(authorTime),
      summary,
    });
  }
  return commits;
}
