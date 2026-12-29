import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import type { Letters } from '#vscode/features/blame/types/hoverCard';

/** What a closed card has of the parts that can give way. */
export interface Layout {
  readonly hasTitleGap: boolean;
  readonly hasSecondRule: boolean;
  readonly isPullsShort: boolean;
  readonly hasChange: boolean;
  readonly bodyCount: number;
}

/** What gives way when a card would need more than its room, in this order (card `len-6`). */
const STEPS: readonly Partial<Layout>[] = [
  {},
  { hasTitleGap: false },
  { hasSecondRule: false },
  { isPullsShort: true },
  { hasChange: false },
  { bodyCount: 1 },
];

/** The rows a card has when nothing gives way. */
export interface CardRows {
  readonly title: number;
  readonly body: number;
  /** The pull requests, and the other rows below them. */
  readonly pulls: number;
  readonly pullNotes: number;
  /** The sides of the changed line. */
  readonly change: number;
}

const heightOf = (
  rows: CardRows,
  layout: Layout,
  author: number,
  line: number,
) => {
  const { edge, gap, rule } = PRESENTATION.hover.room;
  const body = Math.min(rows.body, layout.bodyCount);
  const pulls =
    (layout.isPullsShort ? Math.min(rows.pulls, 1) : rows.pulls) +
    rows.pullNotes;
  const change = layout.hasChange ? rows.change : 0;
  return [
    edge + author + (layout.hasTitleGap ? gap : 0) + rows.title * line,
    body > 0 ? gap + body * line : 0,
    gap + line,
    pulls > 0 ? rule + pulls * line : 0,
    change > 0 ? (layout.hasSecondRule ? rule : gap) + change * line : 0,
  ].reduce((sum, part) => sum + part, 0);
};

/**
 * Chooses the fullest layout a closed card has room for without scrolling, or the smallest one.
 * @param author - The height of the author's row in pixels.
 */
export function chooseLayout(
  rows: CardRows,
  author: number,
  { line }: Letters,
): Layout {
  let layout: Layout = {
    hasTitleGap: true,
    hasSecondRule: true,
    isPullsShort: false,
    hasChange: rows.change > 0,
    bodyCount: PRESENTATION.hover.bodyLines,
  };
  for (const step of STEPS) {
    layout = { ...layout, ...step };
    if (
      heightOf(rows, layout, author, line) <= PRESENTATION.hover.room.height
    ) {
      break;
    }
  }
  return layout;
}
