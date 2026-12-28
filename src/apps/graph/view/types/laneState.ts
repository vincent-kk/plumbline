/** Which lines are in which lanes below a row. */
export interface LaneState {
  /** For each lane the commit it waits for. */
  readonly waiting: readonly number[];
  /** For each lane in use the number of its line. */
  readonly numbers: readonly number[];
  /** The lines that began at the row in another lane than its own: that lane and their lane. */
  readonly begun: readonly (readonly [top: number, lane: number])[];
  /** The lines of the row that joined a lane in use: the row's lane and that lane. */
  readonly joined: readonly (readonly [top: number, lane: number])[];
  /** The number of the next line. */
  readonly nextNumber: number;
}
