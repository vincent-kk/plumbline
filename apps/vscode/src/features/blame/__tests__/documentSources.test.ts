// filid:contract AC-blame-view-sources
import { describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  emptyDocument,
  REVISION_KIND,
  revisionUri,
} from '#vscode/tools/revisions';
import { sourceOf } from '../lib/documents/versions/sourceOf';
import { gitUri, revisionOf } from './helpers/versionUris';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const ID = 'a'.repeat(40);
const LONG_ID = 'b'.repeat(64);
const PLACE = { fsPath: '/repo/a.txt' };
const WITH_NUL = `/repo/a${String.fromCharCode(0)}`;
const ofGit = (query: string) =>
  sourceOf(vscode.Uri.from({ scheme: 'git', path: '/repo/a.txt', query }));

describe('what a document shows', () => {
  it('is the file on the disk', () => {
    expect(sourceOf(vscode.Uri.file('/repo/a.txt'))).toEqual({ shows: 'file' });
  });

  it.each([
    ['HEAD', { shows: 'commit', place: PLACE }],
    [ID, { shows: 'commit', place: PLACE, commit: ID }],
    [LONG_ID, { shows: 'commit', place: PLACE, commit: LONG_ID }],
    ['', { shows: 'index', place: PLACE }],
    ['~', { shows: 'index', place: PLACE }],
  ])('is of git with the ref "%s"', (ref, source) => {
    expect(sourceOf(gitUri('/repo/a.txt', ref))).toEqual(source);
  });

  it.each([
    ...['~1', '~2', '~3', 'index', 'wt', 'main', `${ID}^`, '--output=x'],
    ...[undefined, null, 1, ['HEAD'], { ref: 'HEAD' }],
  ])('is nothing with the ref %j', (ref) => {
    expect(sourceOf(gitUri('/repo/a.txt', ref))).toBeUndefined();
  });

  it.each([
    ...['', '{', 'null', '1', '"HEAD"', '[]', '{"ref":"HEAD"}'],
    ...['{"path":1,"ref":"HEAD"}', '{"path":"","ref":"HEAD"}'],
    JSON.stringify({ path: WITH_NUL, ref: 'HEAD' }),
  ])('is nothing with the query %s', (query) => {
    expect(ofGit(query)).toBeUndefined();
  });

  it('is a file at a commit in one of our own', () => {
    const place = { gitDir: '/repo/.git', path: new Uint8Array([0x61]) };
    expect(sourceOf(revisionOf('/repo/.git', ID, 'a'))).toMatchObject({
      ...{ shows: 'commit', commit: ID, place },
    });
  });

  it('is nothing for a patch, an empty side and other schemes', () => {
    const patch = { kind: REVISION_KIND.commit, gitDir: '/repo/.git' };
    const uris = [
      revisionUri({ ...patch, commit: ID }, 'patch'),
      emptyDocument({ root: '/repo' }, 'a.txt'),
      vscode.Uri.from({ scheme: 'output', path: '/a', query: '' }),
      vscode.Uri.from({
        ...{ scheme: 'plumbline-revision', path: '/a', query: 'broken' },
      }),
    ];
    expect(uris.map(sourceOf)).toEqual(uris.map(() => undefined));
  });
});
