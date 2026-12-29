import type { BlamedDocument } from '#vscode/features/blame';

/** When the code lenses of a document came, for tests in a window. */
export interface LensTiming {
  /** Milliseconds from when the document was shown until VS Code first asked for its lenses. */
  readonly firstProvideMs: number;
  /** And until the first of them had a text. */
  readonly firstResolveMs: number | undefined;
  /** The lines of the lenses that have one, in their order, counted from 0. */
  readonly resolvedLines: readonly number[];
}

/** What is noted of the lenses of each open document. */
export interface LensTimings {
  /** Notes that VS Code asked for them. */
  provided(document: BlamedDocument): void;
  /** Notes that the lens of a line got its text. */
  resolved(document: BlamedDocument, line: number): void;
  of(document: BlamedDocument): LensTiming | undefined;
}

/** Creates an empty note; what it holds of a document goes with it. */
export function createLensTimings(): LensTimings {
  const documents = new WeakMap<
    BlamedDocument,
    { firstProvideMs: number; firstResolveMs?: number; lines: Set<number> }
  >();
  const since = ({ shownAt }: BlamedDocument) => performance.now() - shownAt;
  return {
    provided: (document) => {
      if (!documents.has(document)) {
        const firstProvideMs = since(document);
        documents.set(document, { firstProvideMs, lines: new Set() });
      }
    },
    resolved: (document, line) => {
      const timing = documents.get(document);
      if (timing !== undefined) {
        timing.firstResolveMs ??= since(document);
        timing.lines.add(line);
      }
    },
    of: (document) => {
      const timing = documents.get(document);
      return (
        timing && {
          firstProvideMs: timing.firstProvideMs,
          firstResolveMs: timing.firstResolveMs,
          resolvedLines: [...timing.lines].sort((a, b) => a - b),
        }
      );
    },
  };
}
