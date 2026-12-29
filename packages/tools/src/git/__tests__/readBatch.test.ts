// filid:contract AC-git-batch
import { describe, expect, it } from 'vitest';
import { readBatch } from '../lib/output/readBatch';

const [A, B, C] = ['a', 'b', 'c'].map((letter) => letter.repeat(40)) as [
  string,
  string,
  string,
];

describe('the output of cat-file --batch', () => {
  const read = (...parts: (string | Uint8Array)[]) =>
    [
      ...readBatch(
        Buffer.concat(parts.map((part) => Buffer.from(part as string))),
      ),
    ].map(({ content, id, type }) => [id[0], type, content.toString('latin1')]);

  it('has the objects byte for byte, also what looks like the line of another one', () => {
    const inside = `${C} blob 3\n`;
    expect(
      read(
        ...[`${A} blob ${inside.length}\n`, inside, '\n'],
        ...[`${B} commit 0\n`, '\n'],
        ...[`${C} blob 3\n`, Uint8Array.of(0, 255, 10), '\n'],
      ),
    ).toEqual([
      ['a', 'blob', inside],
      ['b', 'commit', ''],
      ['c', 'blob', '\0\xff\n'],
    ]);
  });

  it('passes over what git does not have, and what was cut off', () => {
    const missing = [`${A} missing\n`, 'HEAD:x y missing\n'];
    const whole = `${B} blob 1\nx\n`;
    expect(read(...missing, whole, `${C} blob 5\nab`)).toEqual([
      ['b', 'blob', 'x'],
    ]);
    expect(read(whole, `${C} bl`)).toEqual([['b', 'blob', 'x']]);
    expect(read()).toEqual([]);
  });
});
