import { MINIMUM_GIT } from '@plumbline/core/tools/git';

/** The commands the manifest contributes; `activate` registers each one by this id. */
export const COMMANDS = {
  openGraph: 'plumbline.graph.open',
  fetchMissingObjects: 'plumbline.blame.fetchMissingObjects',
  optimizeRepository: 'plumbline.repository.optimize',
  openCommit: 'plumbline.commit.open',
  /** At the top right of a tab that has only some files of a commit. */
  openPreviousOfCommit: 'plumbline.commit.openPreviousFiles',
  openNextOfCommit: 'plumbline.commit.openNextFiles',
  copyCommitId: 'plumbline.commit.copyId',
  openCommitPatch: 'plumbline.commit.openPatch',
  openCommitOnGithub: 'plumbline.commit.openOnGithub',
  showCommitInGraph: 'plumbline.commit.showInGraph',
  openFileAtCommit: 'plumbline.file.openAtCommit',
  openPreviousChange: 'plumbline.line.openPreviousChange',
  showFileHistory: 'plumbline.file.showHistory',
  pinCommitDetails: 'plumbline.commitDetails.pin',
  unpinCommitDetails: 'plumbline.commitDetails.unpin',
  openChangedFiles: 'plumbline.changedFiles.openAll',
  viewFilesAsList: 'plumbline.files.viewAsList',
  viewFilesAsTree: 'plumbline.files.viewAsTree',
  openHistoryPull: 'plumbline.history.openPull',
  openHistoryCommit: 'plumbline.history.openCommit',
  copyHistoryCommitId: 'plumbline.history.copyCommitId',
  showHistoryInGraph: 'plumbline.history.showInGraph',
  toggleFileBlame: 'plumbline.fileBlame.toggle',
  toggleCommits: 'plumbline.fileBlame.toggleCommits',
  /** Each half of it, for the button at the top right, which has another name by what is shown. */
  hideCommits: 'plumbline.fileBlame.hideCommits',
  showCommits: 'plumbline.fileBlame.showCommits',
  signIn: 'plumbline.github.signIn',
  lookUpPullRequest: 'plumbline.pullRequest.lookUp',
  openPullRequest: 'plumbline.pullRequest.open',
  copyPullRequestLink: 'plumbline.pullRequest.copyLink',
  reviewPullRequest: 'plumbline.pullRequest.review',
  compareWithComments: 'plumbline.review.compareWithComments',
  compareWithoutComments: 'plumbline.review.compareWithoutComments',
  openComparedFile: 'plumbline.review.openComparedFile',
  chooseMessageModel: 'plumbline.commitMessage.chooseModel',
  writeMessage: 'plumbline.commitMessage.write',
  stopMessage: 'plumbline.commitMessage.stop',
} as const;

/**
 * The command only the item of the status bar runs, which is reached by keys too. The manifest leaves it
 * out, so it is not in the command palette beside what its list offers.
 */
export const MENU_COMMANDS = { show: 'plumbline.menu.show' } as const;

/**
 * The commands only rows of the side bar run, with an argument of theirs. The manifest leaves
 * them out, so they are not in the command palette.
 */
export const ROW_COMMANDS = {
  /** Opens the reviewer for a pull request of `Commit Details`, or for the line's. */
  reviewLine: 'plumbline.pullRequest.reviewLine',
} as const;

/**
 * The commands of the buttons in the head of the reviewer. The manifest contributes them for their icons and keeps them
 * out of the command palette.
 */
export const REVIEW_HEAD_COMMANDS = {
  refresh: 'plumbline.review.refresh',
  openAll: 'plumbline.review.openAll',
  /** At the top right of a tab that has only some of them. */
  openPrevious: 'plumbline.review.openPreviousFiles',
  openNext: 'plumbline.review.openNextFiles',
} as const;

/**
 * The commands of the buttons at a comment of the reviewer. The manifest puts them there and keeps them out of the
 * command palette.
 */
export const REVIEW_COMMENT_COMMANDS = {
  add: 'plumbline.review.addComment',
  delete: 'plumbline.review.deleteComment',
} as const;

/** The commands only a press on a row of the side bar runs, with an argument; the manifest leaves them out. */
export const FILE_COMMANDS = {
  openChangedFile: 'plumbline.changedFiles.openFile',
  openHistoryChange: 'plumbline.history.openChange',
  fetchHistory: 'plumbline.history.fetchRest',
} as const;

/** The command only a link of the hover runs, with an argument; the manifest leaves it out. */
export const HOVER_COMMANDS = { showView: 'plumbline.hover.showView' } as const;

/** The command only a code lens runs, with an argument; the manifest leaves it out. */
export const CODE_LENS_COMMANDS = {
  showFunctionHistory: 'plumbline.function.showHistory',
} as const;

/** The messages the commands show; draft texts that may change. */
export const COMMAND_TEXT = {
  optimizeProgress: 'Optimizing repository',
  optimizeDone:
    'Repository optimized: Plumbline can now find file history faster.',
  optimizeFailed: 'Optimize Repository failed',
  gitMissing: 'git was not found on the search path.',
  /** Before what the installed git says of its version, such as `git version 2.40.0`. */
  gitTooOld: `Git ${MINIMUM_GIT} or later is required, and`,
  /** After it. */
  gitInstalled: 'is installed.',
  optimizeNoFile: 'Open a file of the repository to optimize.',
  /** The placeholder of the list of hosts to sign in to. */
  signInHost: 'Choose the GitHub host to sign in to',
  /** Before the name of a host. */
  signedIn: 'Signed in to',
  notSignedIn: 'Not signed in to',
  /** After the name of a host VS Code gave no sign-in for, before the `gh` command. */
  signInWithGh: 'Or sign in with the GitHub CLI:',
  /** Before the entries of the Enterprise host setting that cannot be used. */
  ignoredHosts:
    'Plumbline ignores these entries of plumbline.github.enterpriseHosts:',
} as const;
