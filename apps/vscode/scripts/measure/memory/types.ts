import type { ReviewedPull } from '#vscode/__tests__/extension/reviewAnswers';

/** What the script prepares for the window. */
export interface MemoryPlan {
  /** The repository that the window works in; it is a copy that goes with the run. */
  readonly root: string;
  /** Files with a text, by their paths in the repository. */
  readonly files: readonly string[];
  /** A branch that is some commits behind. */
  readonly side: string;
  /** The branch that is checked out at first. */
  readonly main: string;
  readonly pulls: readonly ReviewedPull[];
}

/** What is counted after a round. */
export interface Reading {
  readonly round: number;
  /** Since the first round began, in seconds. */
  readonly seconds: number;
  /** Bytes, after a collection. */
  readonly memory: {
    /** The objects of the extension host, those of VS Code itself among them. */
    readonly heap: number;
    /** What stands outside of the heap, such as the arrays of numbers of a graph. */
    readonly outside: number;
    /** The whole process of the extension host. */
    readonly process: number;
    /** The objects of the pages that are open. */
    readonly pages: number;
    /** All processes that draw the window and its pages. */
    readonly drawing: number;
  };
  /** How many there are of what could be left behind. */
  readonly counts: Readonly<Record<string, number>>;
}
