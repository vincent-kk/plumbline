import type { DropTarget } from '../model/dropTarget';

/** A piece of a sentence: words, or the title of a commit, which stands out. */
type Part = string | { readonly name: string };

/** What is said beside the pointer while commits are dragged. */
export interface DropText {
  readonly icon: 'combine' | 'move' | 'circle-slash';
  readonly parts: readonly Part[];
}

/** Names the commits that others would lie between, or be joined with. */
function besideOf(
  { above, below, place }: DropTarget,
  titleOf: (row: number) => string,
): readonly Part[] {
  const name = (row: number) => ({ name: titleOf(row) });
  if (place.how === 'onto') {
    return [name(place.row)];
  }
  if (above !== undefined && below !== undefined) {
    return ['between ', name(above), ' and ', name(below)];
  }
  return above === undefined
    ? ['above ', name(place.row)]
    : ['below ', name(above)];
}

/**
 * Says what a drop would do, or why there can be none.
 * @param target - Where the pointer is; nothing outside of the commits that can be moved.
 * @param canDrop - Whether anything would be different afterwards.
 * @param count - How many commits are dragged.
 */
export function dropText(
  target: DropTarget | undefined,
  canDrop: boolean,
  count: number,
  titleOf: (row: number) => string,
): DropText {
  if (target === undefined || !canDrop) {
    const why =
      target === undefined
        ? 'Only among the last commits of this branch'
        : 'It is here already';
    return { icon: 'circle-slash', parts: [why] };
  }
  const beside = besideOf(target, titleOf);
  return target.place.how === 'onto'
    ? { icon: 'combine', parts: ['Squash into ', ...beside] }
    : {
        icon: 'move',
        parts: [count === 1 ? 'Move ' : `Move ${count} commits `, ...beside],
      };
}
