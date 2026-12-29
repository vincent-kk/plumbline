import { expect, it, vi } from 'vitest';
import { REVIEW_TEXT } from '../constants/presentation';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const textsOf = (value: unknown): string[] =>
  typeof value === 'object' && value !== null
    ? Object.values(value).flatMap(textsOf)
    : [String(value)];

it('has no emoji in any text', () => {
  const texts = textsOf(REVIEW_TEXT).join('');
  expect(/\p{Extended_Pictographic}/u.test(texts)).toBe(false);
});
