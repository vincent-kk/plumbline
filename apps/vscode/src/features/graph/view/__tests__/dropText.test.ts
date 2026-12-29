// filid:contract AC-graph-view-dragging
import { expect, it } from 'vitest';
import { dropTarget } from '../lib/model/dropTarget';
import { dropText } from '../lib/words/dropText';

/** What is said over a row, a third one of which belongs to another branch. */
const told = (row: number, within: number, count = 1, canDrop = true) => {
  const target = dropTarget([0, 1, 3], row, within);
  const { icon, parts } = dropText(
    target,
    ...([canDrop, count, (of: number) => `c${of}`] as const),
  );
  const words = parts.map((one) =>
    typeof one === 'string' ? one : `<${one.name}>`,
  );
  return [icon, words.join('')];
};

it('names the commits that others are joined with or lie between', () => {
  expect(told(1, 0.5)).toEqual(['combine', 'Squash into <c1>']);
  expect(told(1, 0.5, 2)).toEqual(['combine', 'Squash into <c1>']);
  expect(told(0, 0.1)).toEqual(['move', 'Move above <c0>']);
  expect(told(1, 0.9)).toEqual(['move', 'Move between <c1> and <c3>']);
  expect(told(2, 0.5, 2)).toEqual([
    ...['move', 'Move 2 commits between <c1> and <c3>'],
  ]);
  expect(told(3, 0.9)).toEqual(['move', 'Move below <c3>']);
});

it('says why a place takes no drop', () => {
  expect(told(1, 0.5, 1, false)).toEqual([
    ...['circle-slash', 'It is here already'],
  ]);
  expect(told(9, 0.5, 1, false)).toEqual([
    ...['circle-slash', 'Only among the last commits of this branch'],
  ]);
});
