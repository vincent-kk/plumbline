import type {
  Change,
  JudgedChanges,
  LineRange,
  NotJudged,
} from '#core/features/pull-request/diff/types/commentVerdict';
import type { Comparison } from '#core/features/pull-request/diff/types/comparison';
import type {
  SourceReading,
  SourceText,
  Span,
} from '#core/features/pull-request/diff/types/sourceText';
import { directiveReach } from './directiveReach';
import { gapAround } from './gapAround';
import { keepsCode } from './keepsCode';
import { lineStartsOf } from './lineStartsOf';
import { rulesOf } from './rulesOf';
import { spansMeeting } from './spansMeeting';

/** Answers for the lines of one side. */
function createSide(source: SourceText, reading: SourceReading) {
  const { text } = source;
  const { isDirective } = rulesOf(source);
  const starts = lineStartsOf(text);
  const placeOf = (line: number) => starts[Math.max(0, line)] ?? text.length;
  const spanOf = ({ start, end }: LineRange, around = 0): Span => ({
    start: placeOf(start - around),
    end: placeOf(end + around),
  });
  const textIn = ({ start, end }: Span) => text.slice(start, end);
  /** The lines that a directive counts. */
  const counted = reading.comments.flatMap((comment): LineRange[] => {
    const reach = directiveReach(textIn(comment));
    if (reach === 0) {
      return [];
    }
    const start = starts.findIndex((place) => place >= comment.end);
    return [{ start, end: start + reach }];
  });
  return {
    textOf: (lines: LineRange) => textIn(spanOf(lines)),
    hasCode: (lines: LineRange) =>
      spansMeeting(reading.spans, spanOf(lines)).length > 0,
    /** Tells whether the code stays as it is with others in the place of all these lines. */
    keepsCode: (all: readonly (readonly [LineRange, string])[]) =>
      keepsCode(
        reading,
        source,
        all.map(([lines, others]) => ({ ...spanOf(lines), others })),
      ),
    /**
     * Tells whether a directive can speak of the lines, or of what they stand before: one among the comments up to the
     * code on both sides, one in the line before or after, and one that counts them.
     */
    hasDirective: (lines: LineRange) => {
      const near = spanOf(lines, 1);
      const gap = gapAround(reading.spans, spanOf(lines).start, text.length);
      const around = {
        start: Math.min(near.start, gap.start),
        end: Math.max(near.end, gap.end),
      };
      return (
        spansMeeting(reading.comments, around).some((one) =>
          isDirective(textIn(one)),
        ) ||
        counted.some((one) => one.start < lines.end && lines.start < one.end)
      );
    },
  };
}

/**
 * Tells which changes of a file are in comments alone. Such a change has only comments and empty lines on both sides, no
 * directive that can speak of it, and leaves every token of the old file as it is when it is made there by itself: the
 * lines of a change can look like comments and still begin one that takes in the code after it. All of them together
 * leave the code of both files, or none is told.
 */
export function judgeChanges({
  base,
  head,
  changes,
}: Comparison): JudgedChanges | NotJudged {
  const before = rulesOf(base).read(base.text);
  const after = rulesOf(head).read(head.text);
  if (before === undefined || after === undefined) {
    return { kind: 'not-judged', why: 'syntax' };
  }
  const old = createSide(base, before);
  const present = createSide(head, after);
  const made = ({ base: lines, head: others }: Change) =>
    [lines, present.textOf(others)] as const;
  const undone = ({ base: others, head: lines }: Change) =>
    [lines, old.textOf(others)] as const;
  const alone = changes.filter(
    (change) =>
      !old.hasCode(change.base) &&
      !present.hasCode(change.head) &&
      !old.hasDirective(change.base) &&
      !present.hasDirective(change.head) &&
      old.keepsCode([made(change)]),
  );
  // One can begin a comment that another ends, though each of them does no harm by itself.
  const isKept =
    old.keepsCode(alone.map(made)) && present.keepsCode(alone.map(undone));
  const found = isKept ? alone : [];
  return {
    kind: 'judged',
    changes: found,
    isCommentsOnly: changes.length > 0 && found.length === changes.length,
  };
}
