// filid:contract AC-blame-view-selector
import { describe, expect, it, vi } from 'vitest';
import { FILE_SELECTOR, HOVER_SELECTOR } from '../constants/fileSelector';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('the lens selectors', () => {
  it('select files on disk only for what is shown over a whole file', () => {
    expect(FILE_SELECTOR).toEqual({ scheme: 'file' });
  });

  it('name each scheme that has a hover', () => {
    expect(HOVER_SELECTOR).toEqual([
      { scheme: 'file' },
      { scheme: 'git' },
      { scheme: 'plumbline-revision' },
    ]);
  });
});
