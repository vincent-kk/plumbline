// filid:contract AC-revisions-names
import { describe, expect, it, vi } from 'vitest';
import {
  decodeRevisionQuery,
  encodeRevisionQuery,
} from '../lib/documents/revisionQuery';
import { revisionUri } from '../lib/documents/revisionUri';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const C = 'c'.repeat(40);

describe('what names a read-only document', () => {
  it('round-trips revision queries', () => {
    for (const query of [
      { kind: 'commit' as const, gitDir: '/repo/.git', commit: C },
      {
        kind: 'file' as const,
        gitDir: '/repo/.git',
        commit: C,
        path: '612e7478',
      },
      { kind: 'empty' as const },
    ]) {
      expect(decodeRevisionQuery(encodeRevisionQuery(query))).toEqual(query);
    }
  });

  it('refuses a query of another kind, a forged commit id or wrong field types', () => {
    for (const forged of [
      'not json',
      JSON.stringify({ kind: 'shell', gitDir: '/r', commit: C }),
      JSON.stringify({ kind: 'commit', gitDir: '/r', commit: 'HEAD' }),
      JSON.stringify({ kind: 'commit', gitDir: 7, commit: C }),
      JSON.stringify({ kind: 'file', gitDir: '/r', commit: C, path: 'zz' }),
      JSON.stringify({ kind: 'file', gitDir: '/r', commit: C }),
    ]) {
      expect(decodeRevisionQuery(forged), forged).toBeUndefined();
    }
  });

  it('names a revision document by what follows the last slash of the git path', () => {
    const named = (name: string) =>
      revisionUri({ kind: 'commit', gitDir: '/repo/.git', commit: C }, name)
        .path;
    expect(named('src/lib/f.txt')).toBe('/ccccccc/f.txt');
    expect(named('f.txt')).toBe('/ccccccc/f.txt');
    expect(named('src/a\\b.txt')).toBe('/ccccccc/a\\b.txt');
  });
});
