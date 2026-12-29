import { WORKTREE } from '#vscode/__tests__/helpers/fakeDependencies';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import type { DetailsFacts } from '../../types/detailsFacts';

/** The present of every made-up fact: December 22, 2026, at noon. */
export const NOW = Date.UTC(2026, 11, 22, 12) / 1000;
export const COMMIT = 'b2'.repeat(20);

/** What is known of a commit by Ann, three days old. */
export const factsOf = (more: Partial<DetailsFacts> = {}): DetailsFacts => ({
  subject: { kind: 'commit', worktree: WORKTREE, commit: COMMIT },
  info: {
    authorName: 'Ann Example',
    authorMail: 'ann@example.invalid',
    authorTime: NOW - 3 * 86_400,
    summary: 'Measure the lean',
  },
  commits: new Map(),
  picture: 'data:image/png;base64,AAAA',
  ...more,
});

/** A file that a commit changed in one way. */
export const fileOf = (status: CommitFile['status']): CommitFile => ({
  status,
  path: 'a.ts',
  oldMode: '100644',
  newMode: '100644',
  oldId: '',
  newId: '',
});
