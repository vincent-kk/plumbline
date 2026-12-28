/** The names of what can be done with a commit, and what is said then. */
export const COMMIT_ACTS = {
  /** The names and codicons of the actions, the same wherever one is offered (card `len-20`). */
  actions: {
    openCommit: { icon: 'git-commit', text: 'Open Commit' },
    previousChange: {
      icon: 'git-compare',
      text: 'Compare with Previous Change',
    },
    fileHistory: { icon: 'history', text: 'File History' },
    copyCommitId: { icon: 'copy', text: 'Copy Commit ID' },
    showInGraph: { icon: 'git-branch', text: 'Show in Graph' },
    commitOnGithub: {
      icon: 'github',
      text: 'Open Commit on GitHub',
    },
  },
  /** What Open Commit says when what it opened is not the whole story. */
  commitFiles: {
    /** Before the number of all files, and after it before the number of those opened. */
    cut: ['This commit changed', 'files;', 'of them are open.'],
    /** For a button at a tab that outlived its repository. */
    repositoryMissing: 'The repository of this commit was not found.',
    /** For such a button when the files on its side have no text. */
    nothingThere:
      'There is nothing to compare on that side: all its files are submodules.',
    parentMissing:
      'This clone has no history before this commit, so every file in it looks added.',
  },
  /** Before the short id that was copied. */
  commitCopied: 'Copied the commit ID',
  /** How long the status bar says that something was copied. */
  copiedMs: 3000,
  noRepository: 'No GitHub repository is known for this line.',
  /** The diff title's name of a side without a previous commit. */
  emptySide: 'empty',
  /**
   * Between the two commits in the diff title. Unicode counts this arrow as pictographic,
   * but it is drawn as text; it is the one exception to the rule against emoji (card
   * `len-11`).
   */
  diffSeparator: ' ↔ ',
} as const;
