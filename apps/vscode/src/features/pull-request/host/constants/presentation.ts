import { MOST_COMMENT_CHARACTERS } from './commentLimit';

/**
 * Every text that the host of the reviewer says: drafts that may change. The words for GitHub's
 * failures are those of `pull-words`.
 */
export const REVIEW_TEXT = {
  separator: ' · ',
  /** Before the number of a pull request. */
  number: '#',
  /** Of the page, which only a screen reader says. */
  title: 'Pull Requests',
  /** The placeholder of the list of repositories. */
  choosePlaceholder: 'Choose the repository whose pull requests to list',
  differs: 'Differs from GitHub',
  severalBases:
    'Several base commits. Some changes may come from the base branch.',
  /** Before each of the two counts. */
  countsHere: 'here',
  countsGithub: 'GitHub',
  files: ['file', 'files'],
  commits: ['commit', 'commits'],
  /** While comments wait for the commits that were read. */
  newCommits:
    'New commits on GitHub. Send or delete your comments to see them.',
  /** What the user did could not be written. */
  notKept: 'This could not be kept on this machine, so it was not changed',
  /** The form of a review, whose page still shows it. */
  formNotKept:
    'What you wrote for the review could not be kept on this machine. It is lost when the window closes.',
  /** What the user did before could not be read. */
  unsentNotRead:
    'Your unsent comments and viewed files could not be read on this machine, so they are not shown',
  /** Why a review was not sent, or not all of it. The page adds from when on it can be sent again. */
  sending: {
    /** Before the number of the pull request, by what arrived. */
    arrived: {
      review: 'Sent your review of',
      marks: 'Sent your viewed marks of',
    },
    notTrusted: 'Nothing was sent. This workspace is not trusted.',
    ownPull: 'Nothing was sent. On your own pull request you can only comment.',
    needsMessage: 'Nothing was sent. A request for changes needs a message.',
    nothing: 'There is nothing to send.',
    other: 'Nothing was sent. Another review is still on its way.',
    /** Before the login. */
    otherAccount:
      'Nothing was sent. GitHub is signed in with another account than the one that wrote this:',
    otherCommits:
      'Your comments belong to other commits than those that are shown.',
    waits:
      'A review from before may still arrive. It is looked for with the next press.',
    lost: 'GitHub did not answer, so your review may have arrived. It is looked for with the next press, and sent again only if it is not there.',
    marksUnknown:
      'GitHub did not answer, so some files may not be marked as viewed. They still wait.',
    /** Before a reason that does not say so itself. */
    nothingSent: 'Nothing was sent.',
    /** Before GitHub's own words. */
    refused: 'GitHub refused:',
    /** Before the reason. */
    notAll: 'Not everything was sent.',
    /** Another window has sent, deleted or changed something of what the user pressed for. */
    changed:
      'What waits was changed in another window. Look at it again first.',
    notWritten:
      'Nothing was sent. What waits could not be read or noted on this machine.',
    notNoted:
      'GitHub has it, but this could not be noted on this machine. The next press looks for it first.',
  },
  /** What is said when the form shows the words of another window in place of those that were written here. */
  replaced:
    'Your review of this pull request was written in another window meanwhile, and shows that text now.',
  /** What is said when the words that are written here take the place of others that this window has not shown. */
  replacing:
    'What you wrote for this review in another window was not shown here, and is replaced by what this window has.',
  /** Offers a text that was not kept, or that something else has taken the place of. */
  copy: 'Copy Text',
  /** Beside the lines of a comparison. */
  comments: {
    title: 'Plumbline Review',
    /** Around the number of a line that a comparison without comments does not have, whose box stands at the next one. */
    leftOut: ['line', ', which is left out here'],
    prompt: 'Comment on these lines',
    placeholder: 'It waits here until you press Send to GitHub',
    waiting: 'Not sent yet',
    /** After the number of the comments that a conversation has more than are read. */
    more: ['more comment is on GitHub', 'more comments are on GitHub'],
    /** In place of an author whose account is gone. */
    gone: 'Deleted account',
    moved:
      'Comment not saved. This line is not among the changes of the pull request.',
    /** A box can stay open beside a comparison of the pull request that was read before. */
    notRead: 'Comment not saved. Open its pull request again first.',
    tooLong: `Comment not saved. It has more than ${MOST_COMMENT_CHARACTERS.toLocaleString('en-US')} characters, the most that GitHub takes.`,
    otherCommit:
      'Comment not saved. Comments on other commits of this pull request still wait. Send or delete them first.',
    failed: 'Comment not saved. It could not be written on this machine.',
  },
  /** Before the reason why not all of it was read. */
  pages: 'Viewed marks and comments could not be read for some files',
  /** Before the reason why a filter hides nothing. */
  unusable: 'not used',
  /** Around a number of files, for a filter of comments that cannot tell. */
  notHidden: {
    before: 'Comments of',
    after: ['not judged, so it is shown', 'not judged, so they are shown'],
  },
  /** For `Open File` beside a comparison. */
  notCheckedOut:
    'The commits of this comparison are not checked out. Switch to the branch of its pull request in Plumbline Review, or pull if you are on it.',
  /** The same, where a shallow clone ends before it could tell. */
  maybeCheckedOut:
    'This clone is shallow, so nothing here tells whether the commits of this comparison are checked out. git fetch --unshallow in a terminal brings the rest.',
  /** Behind the text of a problem that the end of a shallow clone can be the reason of. */
  cloneEnd:
    'This clone may end before it. git fetch --unshallow in a terminal brings the rest',
  /** Of lines that differ in comments alone: how clear their letters are, and what stands once behind the first. */
  commentsOnly: {
    ...{ opacity: '0.6', label: 'comments only', margin: '0 0 0 3ch' },
    /** A color of the theme, which stays readable on its green and its red. */
    color: 'editorCodeLens.foreground',
    /**
     * What makes a mark of the words. VS Code has no option for the corners, the size and the room inside, so they
     * follow the border, which it writes into the style as it is.
     */
    border:
      '1px solid color-mix(in srgb, currentColor 50%, transparent); border-radius: 3px; font-size: 0.85em; padding: 0 5px',
  },
  /** Why the comments of a file are not judged. */
  unjudged: {
    syntax: 'Comments not judged: could not be parsed',
    size: 'Comments not judged: over 1 MB',
    unread: 'Comments not judged: could not be read',
    failed: 'Comments not judged',
    language:
      'Comments in this language are not judged. It can be added in the setting plumbline.pullRequest.commentSyntax',
  },
  /** A tab that has only some of the files. */
  cut: {
    /** For its buttons, when both commits or their repository are gone. */
    missing:
      'The files of this comparison were not found. Open its pull request again in Plumbline Review.',
    /** For them, when no file on their side can be opened. */
    nothing:
      'There is nothing to compare on that side: its files are hidden by a filter or are submodules.',
  },
  /** A comparison without comments. */
  stripped: {
    /** Behind the path in the title of the tab. */
    title: 'without comments',
    /**
     * Around the path, in place of a comparison that would show nothing. It tells only of the two texts: a comment that
     * comes between a directive and its line changes what the directive speaks of.
     */
    same: ['Without its comments,', 'is the same on both sides'],
    /** Before the path of a file whose only comments, if any, are such directives. */
    none: 'There is no comment to leave out of',
    /** In place of a text that ended with the window. */
    gone: 'This text ended with its window. Open the comparison again from the pull request.',
  },
  /** What a press on the button for the branch did not do. */
  branch: {
    notSwitched: 'Not switched.',
    /** Before git's own words. */
    git: 'Git:',
    /** Before a name, and behind it when the switch was made and the rest was not. */
    notUpdated: ['Switched to', 'but it could not be fast-forwarded.'],
    /** Before the words of a hook or of git after the switch was made. */
    said: 'Switched.',
    /** By the reason that the operations of the repository give. */
    reasons: {
      'not-trusted': 'This workspace is not trusted.',
      busy: 'Another Git operation is running in this repository.',
      changed: 'The repository changed meanwhile. Try again.',
      'operation-in-progress':
        'Finish or abort the Git operation in progress first.',
      'invalid-name': 'Git does not take the name of this branch.',
      'name-taken': 'Another branch has a name in the way.',
      'not-found': 'The branch is no longer there.',
      'no-remote':
        'The remote of this pull request is no longer in this repository.',
      'other-remote': 'The local branch of this name follows another remote.',
    },
  },
  added: '+',
  removed: '−',
  problems: {
    'no-worktree': {
      kind: 'note',
      text: 'Open a file of a git repository first',
    },
    'no-github-remote': { kind: 'note', text: 'No remote is on GitHub' },
    'no-such-pull': { kind: 'note', text: 'No such pull request' },
    'git-sign-in': {
      kind: 'problem',
      text: 'Git could not sign in to',
      /** After the host. */
      rest: 'This is separate from the GitHub sign-in. Set up a git credential helper or an SSH key for this host.',
    },
    'git-host-key': {
      kind: 'problem',
      text: 'Git does not know the SSH host key of',
      /** After the host. */
      rest: 'Connect to it once in a terminal, then try again.',
    },
    'fetch-failed': {
      kind: 'problem',
      text: 'Fetching the pull request failed',
    },
    'head-not-found': {
      kind: 'problem',
      text: 'The commits of this pull request were not found',
    },
    'base-not-found': { kind: 'problem', text: 'Base not found' },
    'rule-refused': {
      kind: 'warning',
      text: 'A rule is not a path inside the repository',
    },
    'rule-unsupported': {
      kind: 'warning',
      text: 'A rule starts with "!", or its braces are nested or too many',
    },
    unexpected: { kind: 'problem', text: 'Failed for an unknown reason' },
    /** Before the kind of git's failure. */
    git: { kind: 'problem', text: 'git failed' },
  },
  /** The box of the command that takes a number or an address. */
  entry: {
    prompt: 'Pull request number or address',
    placeholder: '123 or https://github.com/owner/repository/pull/123',
    invalid: 'This is neither a number nor the address of a pull request.',
    /** After the name of a repository. */
    otherRepository: "is not a repository of this folder's remotes.",
    /** After the name of a host. */
    otherHost: 'is not a known GitHub host.',
  },
} as const;
