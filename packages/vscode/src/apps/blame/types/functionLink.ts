/** Names a function of a document, by its lines counted from 0. */
export interface FunctionLink {
  readonly uri: string;
  readonly line: number;
  readonly lastLine: number;
  /** As the language names it. */
  readonly name: string;
}
