/** The words of a commit's pull request, by grade and circumstance (card `len-24`), wherever one is shown. */
export const PULL_TEXT = {
  /** Before the number. */
  label: 'PR #',
  /** Between the parts of one line. */
  separator: ' · ',
  /**
   * The icon stands where the state is not known, as before GitHub has answered. A number of the first two comes from a merge
   * in the history, so they have the icon of a merge: it is the one that stays once the answer is here.
   */
  grades: {
    confirmed: { icon: 'git-merge', text: 'Confirmed' },
    unconfirmed: { icon: 'git-merge', text: 'Unconfirmed' },
    open: { icon: 'git-pull-request', text: 'Open' },
    none: { icon: 'circle-slash', text: 'No pull request' },
  },
  /** What GitHub says of a pull request, with the theme color of its icon. */
  states: {
    open: {
      icon: 'git-pull-request',
      color: 'plumbline.pullRequest.openForeground',
      text: 'opened',
    },
    closed: {
      icon: 'git-pull-request-closed',
      color: 'plumbline.pullRequest.closedForeground',
      text: 'closed',
    },
    merged: {
      icon: 'git-merge',
      color: 'plumbline.pullRequest.mergedForeground',
      text: 'merged',
    },
  },
  /** What is doubtful about a number read from a merge. */
  notes: {
    outer: { icon: 'info', text: 'Number of an enclosing merge' },
    'guard-refused': {
      icon: 'info',
      text: 'The merge names another repository owner',
    },
  },
  /** In the tooltip of the pull request of a commit that GitHub does not know. */
  rewritten:
    'This commit was rewritten after the merge and is matched by the time of the merge',
  /** Before the number the history names, when GitHub names another one or none. */
  localNumber: { icon: 'git-commit', text: 'The history names' },
  /** The mark of an answer from the cache while GitHub cannot be asked. */
  stored: { icon: 'database', text: 'Stored answer' },
  circumstances: {
    'looking-up': { icon: 'loading~spin', text: 'Looking up on GitHub' },
    'not-looked-up': {
      icon: 'circle-slash',
      text: 'Pull request not looked up',
    },
    unreachable: { icon: 'debug-disconnect', text: 'GitHub unreachable' },
    'auth-required': { icon: 'key', text: 'Sign-in needed' },
    'not-on-remote': {
      icon: 'repo-push',
      text: 'Not on a remote branch as of the last fetch',
    },
    'remote-undecided': { icon: 'question', text: 'Remote not decided' },
    'host-undecided': { icon: 'question', text: 'GitHub host not known' },
    'unsupported-host': { icon: 'globe', text: 'Not a known GitHub host' },
  },
  /** `unsupported-host` without a host: other remotes can be on GitHub, but none of them has the commit. */
  noGithubRemote: { icon: 'globe', text: 'No GitHub remote has this commit' },
  /** `unreachable` while GitHub's limit lasts, and the word before its end. */
  limited: { icon: 'watch', text: 'GitHub limit reached' },
  until: 'until',
  /** Before the setting that settles a circumstance. */
  settle: 'set',
  settings: {
    'host-undecided': 'plumbline.github.sshHostAliases',
    'unsupported-host': 'plumbline.github.enterpriseHosts',
  },
  /** In place of `auth-required` when there is a sign-in, by where it came from. */
  noAccess: {
    gh: 'No access with the sign-in of the GitHub CLI',
    vscode: 'No access with the sign-in of VS Code',
  },
  /** The dialog of VS Code follows, which the dots tell. */
  signIn: { icon: 'sign-in', text: 'Sign In to GitHub…' },
  lookUp: { icon: 'refresh', text: 'Look Up Pull Request' },
  open: { icon: 'github', text: 'Open PR' },
  review: { icon: 'diff-multiple', text: 'Review Changes' },
  /** Characters of a tooltip. */
  tipLimit: 500,
} as const;
