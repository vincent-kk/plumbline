/** A process as Windows lists it. */
export interface ListedProcess {
  readonly pid: number;
  /** The number of the one that started it, which can have ended, and whose number can be given to another by now. */
  readonly parent: number;
  /** When it began, in ticks of the system. */
  readonly began: number;
  /** The name of its file, without a folder. */
  readonly name: string;
}

/** What Windows does with processes; a test gives its own. */
export interface ProcessTools {
  /** Lists all processes, or gives nothing where the system refuses it. */
  list(): Promise<readonly ListedProcess[] | undefined>;
  /**
   * Ends processes by force.
   * @param isTree - With all that they started.
   * @returns Whether the system says that it did.
   */
  end(pids: readonly number[], isTree: boolean): Promise<boolean>;
}

/**
 * Who is ended first where a process cannot be asked to end: `all` at once, or `startedFirst`, so that the started program sees
 * its own ones fail and ends in order. `allUntilGone` is `all` for one that changes something: like `startedFirst` it is over only
 * when the program is.
 */
export type EndOrder = 'all' | 'allUntilGone' | 'startedFirst';
