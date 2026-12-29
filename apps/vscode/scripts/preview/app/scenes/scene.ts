import type { GraphCase } from '../graph/graphCase';
import type { ReviewCase } from '../review/reviewCase';
import type { World } from '../world/world';

/** Where a scene's text is looked for on the page; `check.mjs` knows how to read each one. */
export type Anchor =
  | 'line-end'
  | 'line-end-look'
  | 'hover'
  | 'hover-names'
  | 'hover-tips'
  | 'code-lens'
  | 'code-lens-tips'
  /** The column of commits: the cells of each line in their order, and whether a rule is above it. */
  | 'commit-column'
  /** Whether the code of all lines begins at one place and stands as high in its line, and how far it is from the line numbers. */
  | 'code-place'
  /** The names of the buttons at the top right of the editor. */
  /** The titles of the boxes of comments in the editors. */
  | 'comment-boxes'
  | 'editor-buttons'
  | 'bands'
  | 'band-rows'
  | 'breakpoint'
  | 'scroll-bar'
  | 'status-bar'
  | 'status-names'
  /** The first icon of the item in the status bar, how wide it is, where the item stands, and its text. */
  | 'status-look'
  | 'side-bar'
  /** The icons of its rows, by their names. */
  | 'side-bar-icons'
  /** The heads of its views with the names of their buttons, and which part of the window has the focus. */
  | 'side-bar-heads'
  /** The buttons above the reviewer: their names and icons, and whether these turn. */
  | 'view-buttons'
  /** What stands above the rows of its views. */
  | 'side-bar-notes'
  | 'commit-details'
  /** What moves sideways in that page, or in the one of the graph, while its icons have no font yet. */
  | 'commit-details-icons'
  | 'graph-icons'
  /** What a screen reader is told of the page of `Commit Details`. */
  | 'commit-details-names'
  /** The names of what the Tab key reaches in that page, in their order. */
  | 'commit-details-tabs'
  /** The page of the graph. */
  | 'graph'
  /** What a screen reader is told of it. */
  | 'graph-names'
  | 'graph-found'
  | 'graph-columns'
  /** How wide each column of its rows is, and the room that none takes. */
  | 'graph-widths'
  /** The entries of the open menu, each with why it is dimmed. */
  | 'graph-menu'
  | 'graph-tools'
  /** Each name of a reference with whether it has the color of the dot in its row. */
  | 'graph-labels'
  /** Whether names of references are cut, and the room of their titles. */
  | 'graph-room'
  /** Which row is picked, whether it is in sight and open, how far down it is, and whether it has the keys. */
  | 'graph-picked'
  /** Whether the corners of the author's picture are cut, and the color of its middle, once it is loaded. */
  | 'picture'
  /** Whether what is told of a commit scrolls, its button for the whole message, and what lies out of sight. */
  | 'graph-message'
  /**
   * The page of the reviewer: its texts, what is written into its form, and what the pointer is told of missing marks and
   * of the button for the branch.
   */
  | 'review'
  /** The line for the branch in the narrowest side bar: which of its words are whole and which names are cut. */
  | 'review-narrow'
  /** The kinds of elements in a description with their attributes, and its texts. */
  | 'review-body'
  /**
   * Its pull requests in the narrowest side bar: whether the state stands beside the name or below it, and whether
   * it is clear of the button or goes under it.
   */
  | 'commit-details-narrow'
  | 'list'
  | 'document'
  /** The comparisons of several files in one editor, and the title of its tab. */
  | 'changes'
  /** The title of a comparison, its lines that are faint, and those that say why. */
  | 'compared'
  | 'message'
  /** The addresses that were opened outside VS Code. */
  | 'browser';

/** What is done after the scene's file is shown, as a user would do it. */
export type Pose =
  | 'hover'
  | 'file-blame'
  | 'fetch'
  | 'file-history'
  | 'open-commit'
  | 'open-commit-patch'
  | 'copy-commit-id'
  | 'commit-on-github'
  | 'file-at-commit'
  | 'previous-change'
  | 'open-pull'
  | 'side-bar'
  | 'changed-files'
  | 'optimize';

/** A text for each kind of theme, of which `check.mjs` expects the one of the theme it shows. */
export interface InEachTheme {
  readonly dark: string;
  readonly light: string;
  readonly highContrast: string;
  readonly highContrastLight: string;
}

/** One state of one element, as it can be chosen in the preview. */
export interface Scene {
  /** The graph, which is shown in place of a file. */
  readonly graph?: GraphCase;
  /** Shown in the list of scenes; unique. */
  readonly title: string;
  readonly world: World;
  /** The comparison of a file of a pull request, shown in place of a file; the commands are run for the other two. */
  readonly comparison?: 'dimmed' | 'without comments' | 'with comments again';
  /** The reviewer of pull requests, shown in the side bar beside the file. */
  readonly review?: ReviewCase;
  /** The file, `src/plumb.ts` when omitted. */
  readonly file?: string;
  /** The cursor line, counted from 1; the first function's body when omitted. */
  readonly line?: number;
  readonly pose?: Pose;
  /** What is done right after the pose, where a scene shows both. */
  readonly thenPose?: Pose;
  /** Another file, which is opened after the pose, as a user goes on to it. */
  readonly nextFile?: string;
  /**
   * What the check presses before it reads: in the pose `side-bar` a button of `Commit Details`, else a
   * link of the hover, a code lens, a row or a button of the side bar;
   * after "line menu: " an entry of the menu of a line's number; after "menu: " an entry of the list of
   * the status bar, which only opens without one; `item card: <link>` a link in the tooltip of that item,
   * and `item card` only opens it.
   * Before " while its piece comes" a button of `Commit Details`, whose page is drawn anew before it is let go of.
   * `view button: <name>` one above the view in the side bar, `editor button: <name>` one at the top right, and after ", then " one of the message that comes.
   * After "go to line: " a line, to which the editor jumps, or several with `, ` between them, one after the other.
   * After "column: " a line, over whose place in the column of commits the pointer goes to stand.
   */
  readonly press?: string;
  /** A text of the file that the check clicks before it reads, which moves the cursor there. */
  readonly thenClick?: string;
  /** Settings of VS Code while the scene is shown; without them the page keeps its own. */
  readonly settings?: Readonly<Record<string, unknown>>;
  /** A line with a breakpoint, counted from 1. */
  readonly breakpoint?: number;
  /**
   * A literal text the element must show. With `isAbsent` it must show others but not this one,
   * or, for an empty text, nothing at all.
   */
  readonly expect: {
    readonly anchor: Anchor;
    /** With a color of ours it is another one in each kind of theme. */
    readonly text: string | InEachTheme;
    readonly isAbsent?: boolean;
    /** Whether the hover must show all without scrolling, with icons in the middle of a line. */
    readonly isTidy?: boolean;
  };
}
