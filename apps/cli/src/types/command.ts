/** Lines of a file, counted from 1, both ends included. */
export interface LineRange {
  readonly from: number;
  readonly to: number;
}

/** What every command can be asked for. */
interface Wishes {
  /** One line of JSON in place of a text. */
  readonly isJson: boolean;
  /** Nothing is asked of GitHub; stored answers and the local history count. */
  readonly isOffline: boolean;
}

/** Which pull requests the lines of a file come from. */
export interface TraceCommand extends Wishes {
  readonly name: 'trace';
  /** As the user wrote it. */
  readonly file: string;
  /** The whole file when missing. */
  readonly lines?: LineRange;
}

/** Which pull requests commits come from. */
export interface PullsCommand extends Wishes {
  readonly name: 'pulls';
  /** Names of commits, and ranges such as `v1.0.0..HEAD`. */
  readonly revisions: readonly string[];
}

/** By which merges commits came into a branch. */
export interface LandedCommand extends Wishes {
  readonly name: 'landed';
  readonly revisions: readonly string[];
  /** The branch, or any other name of a commit. */
  readonly into: string;
}

/** A command as it was asked for. */
export type Command = TraceCommand | PullsCommand | LandedCommand;
