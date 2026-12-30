import { GIT_UNUSABLE } from '@plumbline/tools/git';
import { PULL_TEXT } from '#vscode/tools/pull-words';

/**
 * Every text and layout value that only the blame shows, in this one place. They are choices that may
 * change without a change of behavior.
 */
export const PRESENTATION = {
  /** Between the author and the time at the line end. */
  authorSeparator: ', ',
  /** Between the time and the summary at the line end, as between the facts of a commit everywhere. */
  summarySeparator: PULL_TEXT.separator,
  /** Columns of a summary at the line end, the ellipsis included. */
  summaryColumns: 50,
  /** The theme color of the text at the line end. */
  lineEndColor: 'plumbline.lineEndForeground',
  lineEndMargin: '0 0 0 3em',
  /** The column of commits left of the code, with whole-file blame. */
  commitColumn: {
    /**
     * The widths of its cells and of the space before the code, in letters. The longest age, `59 minutes ago`, fills its cell, so
     * that of the picture begins with a space. That of the title is as wide as the user wants.
     */
    widths: { when: 14, picture: { left: 0.5, width: 2.5 }, gap: 2 },
    /** In a cell without a text: one without any content is left out, and its room with it. */
    empty: '\u00a0',
    /** Theme colors: of its texts, and of the rule above a line where the commit changes. */
    color: 'descriptionForeground',
    ruleColor: 'tree.inactiveIndentGuidesStroke',
    /** Said to whoever asks for the column where there is none. The name of the language stands between two parts, and behind the act. */
    linesWrap: {
      why: [
        'Commits are not shown where lines wrap. You can turn word wrap off for',
        'in your user settings.',
      ],
      act: 'Turn Off Word Wrap for',
      still: [
        'Word wrap is off for',
        'in your user settings now, but the settings of this workspace turn it on again, so commits are not shown here.',
      ],
    },
  },
  /**
   * The band of whole-file blame, left of the line number: its width and the space to its
   * right in pixels, and its pieces in percent of the line's height. Uncommitted is a state,
   * so its band differs in shape too; the age bands show a degree and differ in color only.
   */
  band: {
    width: 4,
    inset: 3,
    whole: [{ from: 0, height: 100 }],
    broken: [
      { from: 10, height: 30 },
      { from: 60, height: 30 },
    ],
  },
  /** The one item of the status bar and its list (card `len-26`). */
  statusItem: {
    /** In the menu by which a user hides items, and in the bar while there is nothing to tell of a line. */
    name: 'Plumbline',
    /** The first icon, which alone tells a state; all are as wide. */
    icons: { usual: 'git-commit', waiting: 'loading~spin', problem: 'warning' },
    /** The room of the author's name, in narrow letters. */
    authorColumns: 20,
    /** Of a line that git says nothing about, in the tooltip and for a screen reader. */
    noBlame: 'No blame for this line',
    placeholder: 'Choose what to show',
    /** Before the second line of an entry: as wide as the icon of the first, and empty. */
    emptyIcon: 'blank',
    /** Beside the name of an entry that is on. */
    isOn: 'on',
    heatmap: {
      icon: 'flame',
      label: 'Blame Heatmap',
      detail: 'Color every line by its age',
    },
    /** Why an entry cannot be had. */
    noFile: 'Open a file of a git repository first',
    noRepository: 'This file is in no git repository',
    noHistory: 'git has no history of this file',
    unsaved: 'Save this file to see its blame',
    /** Before the name of the status that is in the way. */
    notYet: 'Not possible now:',
  },
  /** The card of the hover (card `len-6`). */
  hover: {
    /** The width of its lines in parts of the letters' size, and the widest in pixels. */
    widthEm: 40,
    widestPx: 730,
    /** The least width of a card outside of an editor, which one of short texts would be narrower than. */
    narrowestEm: 30,
    /** How wide a letter of a fixed width is, in parts of its size. */
    fixedLetterEm: 0.602,
    /** The lines of the title and the message, and the pull requests, of a closed card at most. */
    titleLines: 4,
    bodyLines: 2,
    pullRows: 3,
    /** What is left of a message whose hover would be too long without its links too. */
    shortBodyLimit: 2500,
    /** Characters of a tooltip. */
    tipLimit: PULL_TEXT.tipLimit,
    /** Characters of a Markdown text that VS Code reads. */
    cardLimit: 100_000,
    /** The height VS Code gives a hover, and its own spaces, in pixels. */
    room: { height: 250, edge: 10, gap: 8, rule: 13 },
    /** After the number of the pull requests that are not shown. */
    more: 'more',
    fewer: 'Show fewer',
    allPulls: 'Show All Pull Requests',
    fewerPulls: 'Show Fewer Pull Requests',
  },
  /** Said in the hover of a line whose commit is the end of a shallow clone. */
  cloneEnd: {
    icon: 'info',
    text: 'This clone ends at this commit, so the line can be older',
  },
  /** Said instead of acting on a line that is in no commit. */
  lineUncommitted: 'This line is not committed yet.',
  /** Said instead of acting on a line that no longer has the commit of the link. */
  lineChanged: 'This line has changed since the link was shown.',
  /** Said of the empty line after the last line feed, which git does not count. */
  lineNotCounted: 'The file ends before this line, so it has no commit.',
  /** What the commands about the pull request of a line say. */
  pullLink: {
    /** Before the number whose link was copied. */
    copied: 'Copied the link of',
    noLink: 'No pull request link is known for this line.',
    /** Said beside the act where a shallow clone ends at the commit of the line. */
    cloneEnd:
      'This clone ends at the commit of this line, so the line can be older than this pull request.',
  },
  /** Said when git could not list the history of a file. */
  historyUnread: 'git could not read the history of this file.',
  /** The placeholder of the file history list. */
  historyPlaceholder: 'Choose a commit to open',
  /** Status bar texts, tooltips and built-in codicons (card `len-11`). */
  status: {
    ownership: {
      icon: 'shield',
      fix: { act: 'check', text: 'Check again' },
      text: 'Repository ownership mismatch',
      tooltip:
        'git refuses this repository because its owner is not the current user. Add it to safe.directory to blame it.',
    },
    deferred: {
      icon: 'cloud-download',
      fix: { act: 'fetch', text: 'Fetch and blame this file' },
      text: 'Blame deferred',
      tooltip:
        'This is a partial clone; blame would fetch missing objects, so it waits for you.',
    },
    gitMissing: {
      icon: 'error',
      fix: { act: 'check', text: 'Check again' },
      ...GIT_UNUSABLE.missing,
    },
    gitOld: {
      icon: 'error',
      fix: { act: 'check', text: 'Check again' },
      ...GIT_UNUSABLE.old,
    },
    failed: {
      icon: 'warning',
      fix: { act: 'check', text: 'Check again' },
      text: 'Blame failed',
      tooltip:
        'git or the disk failed while the history of this file was read. It is tried again when the file is shown again.',
    },
    fetching: {
      icon: 'sync~spin',
      text: 'Fetching blame data',
      tooltip: 'Fetching the objects this file needs from the promisor remote.',
    },
    fetchFailed: {
      icon: 'warning',
      fix: { act: 'fetch', text: 'Try again' },
      text: 'Blame fetch failed',
      tooltip:
        'Fetching the missing objects failed. Check the network and your git sign-in for this remote.',
    },
    ignoreRevs: {
      icon: 'eye-closed',
      text: 'Ignoring revisions',
      tooltip:
        'Blame skips the commits listed in .git-blame-ignore-revs. Turn off plumbline.blame.useIgnoreRevsFile to see them.',
    },
    loading: {
      icon: 'loading~spin',
      text: 'Loading blame',
      tooltip:
        'Blame of this file is still running; lines show their commits as they arrive.',
    },
    ignoreFileInvalid: {
      icon: 'warning',
      fix: { act: 'settings', text: 'Open the setting' },
      text: 'Ignore file invalid',
      tooltip:
        'git refused .git-blame-ignore-revs, so blame shows every commit. Fix the file or turn off plumbline.blame.useIgnoreRevsFile.',
    },
  },
} as const;
