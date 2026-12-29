import * as vscode from 'vscode';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import { changeTitle } from '#vscode/tools/commit-acts';
import { openChange, openVersion, type Span } from '#vscode/tools/revisions';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { PageMessage } from '../../types/pageMessage';

type Act = Extract<PageMessage, { readonly kind: 'file' }>['act'];

/** What can be done with a file between two commits. */
export const FILE_ACTS: {
  readonly [A in Act]: (
    wt: RepoWorktree,
    span: Span,
    file: CommitFile,
  ) => Promise<void>;
} = {
  'open-change': (wt, span, file) =>
    openChange(wt, span, file, (left, right) =>
      changeTitle(file.path, left, right),
    ),
  'open-file': openVersion,
  'copy-path': async (_wt, _span, { path }) =>
    vscode.env.clipboard.writeText(path),
};
