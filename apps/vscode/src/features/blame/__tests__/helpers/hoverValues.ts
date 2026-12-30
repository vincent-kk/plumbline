// Made-up values the card of the hover is drawn from, and a way to read a card as it is seen.
import type {
  HoverCommit,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';

export const NOW = Date.UTC(2026, 11, 22, 12) / 1000;
export const DAY = 86_400;
export const COMMIT = 'b2'.repeat(20);
export const REPOSITORY = 'https://github.com/o/r';

/** A frame of the usual letters, with a command id that says what it does. */
export const frameOf = (more: Partial<HoverFrame> = {}): HoverFrame => ({
  letters: { size: 12, line: 18 },
  leastWidth: 40,
  view: { isExpanded: false, hasAllPulls: false },
  commands: {
    openCommit: 'open',
    copyCommitId: 'copy',
    previousChange: 'previous',
    showInGraph: 'graph',
    fileHistory: 'history',
    openCommitOnGithub: 'github',
    showHoverView: 'view',
    signIn: 'sign-in',
    lookUp: 'look-up',
  },
  nowSeconds: NOW,
  timeZone: 'UTC',
  ...more,
});

/** A commit of three days ago with nothing below its title. */
export const commitOf = (more: Partial<HoverCommit> = {}): HoverCommit => ({
  target: { uri: 'file:///repo/a.txt', line: 4, commit: COMMIT },
  info: {
    authorName: 'Ann Example',
    authorMail: 'ann@example.invalid',
    authorTime: NOW - 3 * DAY,
    summary: 'Measure the lean',
  },
  places: { repositoryUrl: REPOSITORY, commits: new Map() },
  picture: 'data:image/png;base64,AAAA',
  hasPrevious: true,
  isCloneEnd: false,
  isIgnored: false,
  ...more,
});

/** Gives a card with the signs that are written as entities, to look for a link or a tooltip. */
export const decoded = (markdown: string): string =>
  markdown.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));

/** Gives a card as it is seen: `(name)` for an icon, the faces of links, one line for a row. */
export const seen = (markdown: string): string =>
  decoded(
    markdown
      // What holds the width is not seen.
      .replace(/<img [^>]*align="left"[^>]*>\n\n/, '')
      .replace(
        /<span class="codicon codicon-still"><span class="codicon codicon-(\w+)[^"]*"><\/span><img [^>]*><\/span>/g,
        '($1)',
      )
      .replace(
        /<span class="codicon codicon-([\w-]+)[^"]*">(?:<img [^>]*>)+<\/span>/g,
        '($1)',
      )
      .replace(/<img [^>]*>/g, ' ')
      .replace(/<\/?span[^>]*>/g, '')
      .replace(/\[([^\]]*)\]\([^()"\s]*(?: "[^"]*")?\)/g, '$1')
      .replace(/<br>|\n\n/g, '\n')
      .replaceAll('**', '')
      .replace(/ +/g, ' '),
  );
