import type { CommitInfo } from '@plumbline/tools/blame-engine';
import type { LineDiff } from '@plumbline/tools/blame-engine/history';
import type { PullTrace } from '@plumbline/tools/pr-trace';
import type { Sha } from '@plumbline/tools/git';
import type { FileTools } from '../lib/hover/card/fileTools';
import type { ActionCommands } from './actionCommands';
import type { LineLink } from './lineLink';
import type { PullCommands } from './pullCommands';
import type { LinkPlaces } from '#vscode/tools/commit-facts';

/** The letters of a hover, which are those of the editor, in pixels. */
export interface Letters {
  readonly size: number;
  /** The height of a line. */
  readonly line: number;
}

/** What of a hover is open; a hover that comes by itself is closed. */
export interface HoverView {
  /** Whether the whole message is shown. */
  readonly isExpanded: boolean;
  /** Whether every pull request has its row. */
  readonly hasAllPulls: boolean;
}

/** The argument of the command that shows a hover again in another view. */
export interface AskedView extends HoverView, Pick<LineLink, 'uri' | 'line'> {
  readonly commit: Sha;
}

/** The commands the hover links to. */
export interface HoverCommands
  extends ActionCommands, Pick<PullCommands, 'signIn' | 'lookUp'> {}

/** Who changed a line and when, for the first row of a card. */
export interface HoverAuthor
  extends
    Pick<HoverCommit, 'picture' | 'trace'>,
    Partial<Pick<HoverCommit, 'isCloneEnd'>> {
  readonly info: Pick<CommitInfo, 'authorName'> &
    Partial<Pick<CommitInfo, 'authorTime'>>;
  /** Says what the time is where it is not that of a commit. */
  readonly timeTip?: string;
}

/** What the hover tells of a line that is not committed. */
export interface HoverUncommitted extends Pick<
  HoverCommit,
  'change' | 'picture' | 'target'
> {
  /** The name of the user, marked as such. */
  readonly userName: string;
  /** When the file was last changed, in Unix seconds; missing when that is not known. */
  readonly changedAt?: number | undefined;
  readonly tools: FileTools;
}

/** What the hover tells of a committed line. */
export interface HoverCommit {
  readonly target: LineLink & { readonly commit: Sha };
  readonly info: CommitInfo;
  /** The message below its title; missing when it was not read in time. */
  readonly body?: string;
  readonly places: LinkPlaces;
  /** Missing when it was not read in time, or no change holds the line. */
  readonly change?: LineDiff;
  readonly trace?: PullTrace;
  /** Where the token in use came from. */
  readonly authSource?: 'gh' | 'vscode';
  /** The picture of the author, to be drawn as it is; missing when the user wants none. */
  readonly picture?: string;
  /** Whether there is a change before this one to compare with. */
  readonly hasPrevious: boolean;
  /** Whether a shallow clone ends at the commit, to which git gives every older line too. */
  readonly isCloneEnd: boolean;
  /** Whether blame passed over an ignored revision for this line. */
  readonly isIgnored: boolean;
}

/** What the rows of a hover are drawn with. */
export interface HoverFrame {
  readonly letters: Letters;
  /** The width that the card has at least, in parts of the letters' size. */
  readonly leastWidth: number;
  readonly view: HoverView;
  readonly commands: HoverCommands;
  readonly nowSeconds: number;
  /** The zone of dates and times; local when omitted. */
  readonly timeZone?: string;
}
