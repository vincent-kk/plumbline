import type { LaneInput, LaneSegments } from './lanes';

/** The next rows as the data gives them, by what the placement needs of them. */
export interface RowPiece extends LaneInput {
  readonly flags: Uint8Array;
  readonly newIds: Uint8Array;
  readonly idBytes: number;
}

/** Every row that has come so far, with its place in the graph. */
export interface PlacedRows {
  readonly count: number;
  /** 1 when the first row is that of the changes, which is in no piece. */
  readonly offset: 0 | 1;
  /** The most lanes beside each other. */
  readonly width: number;
  /** The row of `HEAD`, once it has come. */
  readonly headRow: number | undefined;
  /** Places the rows that follow. */
  add(piece: RowPiece): void;
  laneOf(row: number): number;
  /** The number of the branch line a row is on. */
  lineOf(row: number): number;
  /** Which of the `LINE_COLOR_COUNT` colors a line has. */
  colorOf(line: number): number;
  flagsOf(row: number): number;
  /** The full id; empty for the row of the changes. */
  idOf(row: number): string;
  /** The row of a full id, once it has come. */
  rowOf(id: string): number | undefined;
  segments(from: number, to: number): LaneSegments;
}
