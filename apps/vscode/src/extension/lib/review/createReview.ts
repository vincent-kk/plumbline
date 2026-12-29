import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { GitRunner } from '@plumbline/core/tools/git';
import {
  readCandidates,
  readPullUrl,
  type GithubClient,
  type RemoteHosts,
} from '@plumbline/core/tools/github';
import { readCommitFiles } from '@plumbline/core/tools/blame-engine/history';
import { createReviewer, type Reviewer } from '#vscode/features/pull-request';
import {
  changedLines,
  createCommentJudge,
  createCompilerThread,
  openPullDiff,
  readChanges,
  visibleFiles,
} from '@plumbline/core/features/pull-request/diff';
import {
  FILE_SCHEME,
  listCommits,
  type RepoLocator,
  type RepoWorktree,
} from '@plumbline/core/tools/repo';
import { SETTINGS_SECTION } from '../../constants/settings';
import { folderProbes } from '../repositories/folderProbes';
import { probeIn } from '../repositories/probeIn';
import { readCommentSyntax } from '../settings/readCommentSyntax';
import { readReviewFilters } from '../settings/readReviewFilters';
import { createUnsentFiles } from './createUnsentFiles';

type Shared = Parameters<typeof createReviewer>[0];

/** What the reviewer is made of. */
export interface ReviewOptions extends Pick<
  Shared,
  'checkout' | 'filesView' | 'folder' | 'keepFilesView' | 'signIn' | 'style'
> {
  readonly runner: GitRunner;
  readonly locator: Pick<RepoLocator, 'locate'>;
  /** Lists the worktrees of the window, which the graph offers too. */
  readonly worktrees: () => Promise<readonly RepoWorktree[]>;
  readonly client: Pick<
    GithubClient,
    'morePull' | 'openedPull' | 'openWriting' | 'pullMarks' | 'pulls'
  >;
  /** Read at every use, so that a changed setting applies at once. */
  readonly hosts: () => RemoteHosts;
  readonly nowSeconds: () => number;
  /** The absolute path of the file that holds the compiler. */
  readonly compilerFile: string;
  /** The folder that keeps what the user did and did not send. It need not be there. */
  readonly unsentFolder: string;
  /** Takes a line about a setting that cannot be used. */
  readonly log: (line: string) => void;
}

/**
 * The files by which the repository the user works in is looked for: the active one, the one found
 * last, and one in each folder.
 */
const placesToLook = (last: string | undefined) => {
  const active = vscode.window.activeTextEditor?.document.uri;
  return [
    ...(active?.scheme === FILE_SCHEME ? [active.fsPath] : []),
    ...(last === undefined ? [] : [last]),
    ...folderProbes(),
  ];
};

/**
 * Joins the reviewer with git, GitHub and the settings. It runs nothing before the user sees the view
 * or runs a command.
 */
export function createReview(options: ReviewOptions): Reviewer {
  const { runner, locator, client, hosts, nowSeconds, compilerFile } = options;
  const { checkout, filesView, folder, keepFilesView, signIn, style } = options;
  const settingsOf = ({ root }: Pick<RepoWorktree, 'root'>) =>
    vscode.workspace.getConfiguration(SETTINGS_SECTION, vscode.Uri.file(root));
  /** What was logged of the settings, each of which is read again for every file. */
  const told = new Set<string>();
  const comments = createCommentJudge(
    runner,
    createCompilerThread(compilerFile),
    (worktree) => {
      const { languages, problems } = readCommentSyntax(settingsOf(worktree));
      problems
        .filter((line) => !told.has(line))
        .forEach((line) => {
          told.add(line);
          options.log(line);
        });
      return languages;
    },
  );
  /** A file name in the worktree the reviewer worked with last. */
  let last: string | undefined;
  const remember = ({ root }: Pick<RepoWorktree, 'root'>) => {
    last = probeIn(root);
  };
  const reviewer = createReviewer({
    ...{ filesView, folder, keepFilesView, signIn, nowSeconds, comments },
    ...{ checkout, ...(style && { style }) },
    currentWorktree: async () => {
      const git = await runner.version();
      if (!git.ok) {
        return git;
      }
      if (last !== undefined && !fs.existsSync(path.dirname(last))) {
        last = undefined;
      }
      for (const file of placesToLook(last)) {
        const located = await locator.locate(file);
        if (!located.ok) {
          return located;
        }
        if (located.value !== undefined) {
          const { worktree } = located.value;
          remember(worktree);
          return { ok: true, value: worktree };
        }
      }
      return { ok: true, value: undefined };
    },
    worktrees: options.worktrees,
    readCandidates: (wt) => readCandidates(runner, wt, hosts()),
    readPullUrl: (text) => readPullUrl(text, hosts()),
    listPulls: (kind, repository, after, signal) =>
      client.pulls(repository, kind, after, signal),
    ...{ pullMarks: client.pullMarks, openedPull: client.openedPull },
    ...{ morePull: client.morePull, openWriting: client.openWriting },
    mayWrite: () => vscode.workspace.isTrusted,
    openDiff: (pull, askFacts, signal) => {
      remember(pull.wt);
      return openPullDiff(runner, askFacts, pull, () => undefined, signal);
    },
    worktreeAt: async (root) => {
      const located = await locator.locate(probeIn(root));
      return located.ok ? located.value?.worktree : undefined;
    },
    changesBetween: (wt, span, signal) => readChanges(runner, wt, span, signal),
    changedLines: (wt, file) => changedLines(runner, wt, file),
    unsent: createUnsentFiles(options.unsentFolder),
    listCommits: (wt, base, head, signal) =>
      listCommits(runner, wt, { base, head }, signal),
    commitFiles: (wt, commit, signal) =>
      readCommitFiles(runner, wt, commit, Infinity, {
        ...{ signal, mayFetch: true },
      }),
    visibleFiles: (wt, { base, files, head }, rules, signal) =>
      visibleFiles(runner, wt, { base, files, facts: { head } }, rules, signal),
    filters: (worktree) => readReviewFilters(settingsOf(worktree)),
  });
  return {
    ...reviewer,
    dispose: () => {
      reviewer.dispose();
      comments.dispose();
    },
    openPage: (worktree, url) => {
      remember(worktree);
      return reviewer.openPage(worktree, url);
    },
  };
}
