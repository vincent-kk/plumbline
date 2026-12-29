// filid:contract AC-pr-view-model
import { describe, expect, it } from 'vitest';
import { createPageModel } from '../lib/model/createPageModel';
import type { FileRow, ListShown, PullAbout } from '../types/told';

const fileOf = (path: string, viewed: FileRow['viewed'] = 'unviewed') =>
  ({ path, kind: 'M', viewed, threads: 0, hasText: true }) as const;
const aboutOf = (number: number, more: Partial<PullAbout> = {}): PullAbout => ({
  ...{ id: `PR_${number}`, number, title: 'Measure doors', updatedAt: 0 },
  state: 'open',
  ...{ unsent: 0, branch: 'doors', base: 'main', isMine: false, files: 3 },
  ...{ additions: 1, deletions: 1, commits: 2, bodyHtml: '', missing: [] },
  ...more,
});
const LIST: ListShown = {
  ...{ state: 'open', rows: [], marks: 'here', hasMore: false },
  isLoading: false,
};
const COMMITS = ['a1', 'b2'].map((id) => ({
  ...{ id, title: id, author: 'ann', at: 0 },
}));
const FILES = [fileOf('a.ts', 'viewed'), fileOf('b.ts'), fileOf('c.md')];

/** A model at the second step, with the files of all changes. */
const reviewing = (more: Partial<PullAbout> = {}) => {
  const model = createPageModel();
  const tellPull = (number = 41, commits = COMMITS) =>
    model.take({
      kind: 'pull',
      pull: {
        about: aboutOf(number, more),
        ...{ commits, told: [], isRenewing: false, isBehind: false, of: '' },
      },
    });
  const tellFiles = (of = '', files: readonly FileRow[] = FILES) =>
    model.take({ kind: 'files', of, head: '', files, hidden: [], filters: [] });
  tellPull();
  tellFiles();
  return { model, tellFiles, tellPull };
};
const pathsOf = (files: readonly FileRow[]) => files.map(({ path }) => path);

describe('the pull request beside the list', () => {
  it('is the one that was pressed last, whatever comes of others until then', () => {
    const model = createPageModel();
    model.take({ kind: 'list', list: LIST });
    expect(model.previewed).toBeUndefined();
    model.preview(1);
    model.preview(2);
    expect(model.previewed).toEqual({ number: 2 });
    model.take({ kind: 'list', list: { ...LIST, preview: aboutOf(1) } });
    expect(model.previewed).toEqual({ number: 2 });
    model.take({ kind: 'list', list: { ...LIST, preview: { loading: 2 } } });
    expect(model.previewed).toEqual({ number: 2 });
    const about = aboutOf(2);
    model.take({ kind: 'list', list: { ...LIST, preview: about } });
    expect(model.previewed).toEqual({ number: 2, about });
    // One that a hover led to comes without a press.
    const told = { kind: 'problem', text: 'It is gone' } as const;
    const preview = { number: 7, told };
    model.take({ kind: 'list', list: { ...LIST, preview } });
    expect(model.previewed).toEqual({ number: 7, told });
  });

  it('is none with another list', () => {
    const model = createPageModel();
    model.take({ kind: 'list', list: { ...LIST, preview: aboutOf(1) } });
    model.preview(undefined);
    expect(model.previewed).toBeUndefined();
  });
});

describe('the files that are shown', () => {
  it('are those of the picked commit, at once when they were told before', () => {
    const { model, tellFiles } = reviewing();
    model.pick('a1');
    expect([model.files, model.shown()]).toEqual([undefined, []]);
    // An answer for another one changes nothing that is shown.
    tellFiles('b2', [fileOf('z.ts')]);
    expect(model.files).toBeUndefined();
    tellFiles('a1', [fileOf('b.ts')]);
    expect(pathsOf(model.shown())).toEqual(['b.ts']);
    model.pick('b2');
    expect(pathsOf(model.shown())).toEqual(['z.ts']);
  });

  it('stay until others are told, but not with a commit that is gone', () => {
    const { model, tellFiles, tellPull } = reviewing();
    model.pick('a1');
    tellPull();
    expect(model.of).toBe('a1');
    model.pick('');
    expect(model.files).toBeDefined();
    tellFiles('a1', [fileOf('b.ts')]);
    model.pick('a1');
    tellPull(41, COMMITS.slice(1));
    // The host tells the files of all changes again only when they are others.
    expect([model.of, model.files?.files]).toEqual(['', FILES]);
    model.pick('a1');
    expect(model.files).toBeUndefined();
  });

  it('stay when the commits are known only after them', () => {
    const { model, tellFiles, tellPull } = reviewing();
    tellPull(42, []);
    tellFiles();
    tellPull(42);
    expect(model.files?.files).toEqual(FILES);
  });

  it('are forgotten at the list, since another pull request may come next', () => {
    const { model, tellPull } = reviewing();
    model.open('b.ts');
    model.take({ kind: 'list', list: LIST });
    tellPull();
    expect([model.files, model.opened]).toEqual([undefined, undefined]);
  });

  it('leave out what a filter hides, and what was viewed when that is wanted', () => {
    const { model } = reviewing();
    const none = { head: '', filters: [] };
    const told = { kind: 'files', of: '', files: FILES, ...none } as const;
    model.take({ ...told, hidden: [2] });
    expect(pathsOf(model.shown())).toEqual(['a.ts', 'b.ts']);
    model.hidesViewed = true;
    expect(pathsOf(model.shown())).toEqual(['b.ts']);
    model.tick(['b.ts'], true);
    expect(model.shown()).toEqual([]);
    // A commit's files were not viewed or not: GitHub knows of a file for all changes alone.
    model.take({ ...told, of: 'a1', hidden: [] });
    model.pick('a1');
    expect(model.shown()).toHaveLength(3);
    expect(model.hasBoxes).toBe(false);
  });

  it('are listed by their folders, and anew only when something of that changes', () => {
    const { model, tellFiles } = reviewing();
    const files = [
      ...[fileOf('src/b.ts'), fileOf('README.md'), fileOf('src/A.ts')],
      fileOf('src/a.test.ts', 'viewed'),
    ];
    tellFiles('', files);
    const listed = model.listed();
    expect(listed).toMatchObject([
      {
        ...{ path: 'src', count: 3, read: 1, box: 'mixed' },
        children: [
          { file: { path: 'src/a.test.ts' } },
          { file: { path: 'src/A.ts' } },
          { file: { path: 'src/b.ts' } },
        ],
      },
      { file: { path: 'README.md' } },
    ]);
    model.open('src/b.ts');
    expect(model.isOpened('src/b.ts')).toBe(true);
    expect(model.listed()).toBe(listed);
    model.tick(['src/b.ts'], true);
    expect(model.listed()).toMatchObject([{ path: 'src', read: 2 }, {}]);
    model.hidesViewed = true;
    expect(model.listed()).toMatchObject([
      { path: 'src', count: 1, read: 0, hidden: 2 },
      {},
    ]);
    model.hidesViewed = false;
    const filesView = { isList: true, isCompact: true };
    model.take({ kind: 'files-view', filesView });
    expect(model.listed()).toHaveLength(4);
    tellFiles('', files.slice(0, 1));
    expect(model.listed()).toHaveLength(1);
  });

  it('have no box where the server cannot tell what was viewed', () => {
    expect(reviewing().model.hasBoxes).toBe(true);
    expect(reviewing({ missing: ['viewed'] }).model.hasBoxes).toBe(false);
  });
});

describe('what was not sent yet', () => {
  it('is what differs from GitHub, before and after the host has written it down', () => {
    const { model } = reviewing();
    model.tick(['a.ts', 'b.ts'], true);
    expect(model.unsent).toEqual({ files: 1, comments: 0, all: 1 });
    model.tick(['a.ts', 'b.ts'], false);
    expect(model.unsent.files).toBe(1);
    expect(FILES.map(model.isRead)).toEqual([false, false, false]);
    const comments = { 'b.ts': 2, 'c.md': 1 };
    model.take({ kind: 'unsent', ticks: { 'c.md': true }, comments });
    expect(FILES.map(model.isRead)).toEqual([true, false, true]);
    expect(model.unsent).toEqual({ files: 1, comments: 3, all: 4 });
    expect(model.commentsOn('b.ts')).toBe(2);
    model.pick('a1');
    expect(model.commentsOn('b.ts')).toBe(0);
  });

  it('is a tick of a file of which GitHub has not told, until that is taken back', () => {
    const { model, tellFiles } = reviewing();
    tellFiles('', [fileOf('a.ts', 'unknown'), fileOf('b.ts', 'viewed')]);
    model.tick(['a.ts', 'b.ts'], true);
    expect(model.listed()).toMatchObject([{ file: { path: 'a.ts' } }, {}]);
    expect(model.unsent.files).toBe(1);
    expect(model.isRead(fileOf('a.ts', 'unknown'))).toBe(true);
    model.tick(['a.ts'], false);
    expect(model.unsent.files).toBe(0);
    expect(model.isRead(fileOf('a.ts', 'unknown'))).toBe(false);
  });

  it('belongs to its pull request', () => {
    const { model, tellPull } = reviewing();
    model.tick(['b.ts'], true);
    model.hidesViewed = true;
    model.open('b.ts');
    tellPull();
    expect([model.unsent.all, model.opened?.path]).toEqual([1, 'b.ts']);
    tellPull(42);
    expect([model.unsent.all, model.hidesViewed]).toEqual([0, false]);
    expect(model.opened).toBeUndefined();
  });

  it('is not that of another repository with the same number', () => {
    const { model, tellPull } = reviewing();
    const commits = COMMITS;
    model.tick(['b.ts'], true);
    model.take({ kind: 'unsent', ticks: {}, comments: { 'b.ts': 1 } });
    model.take({
      kind: 'pull',
      pull: {
        about: aboutOf(41, { id: 'PR_other' }),
        ...{ commits, told: [], isRenewing: false, isBehind: false, of: '' },
      },
    });
    expect([model.unsent.all, model.files]).toEqual([0, undefined]);
    tellPull();
    expect(model.commentsOn('b.ts')).toBe(0);
  });

  it('is nothing for a file with the name of what every object has', () => {
    const { model } = reviewing();
    const names = ['constructor', 'toString', 'valueOf', '__proto__'];
    const files = names.map((name) => fileOf(name));
    expect(files.map(model.isRead)).toEqual(names.map(() => false));
    expect(names.map(model.commentsOn)).toEqual(names.map(() => 0));
    model.tick(['__proto__'], true);
    expect(files.map(model.isRead)).toEqual([false, false, false, true]);
    // As the message arrives.
    const said = JSON.parse('{"__proto__":2}') as Record<string, number>;
    model.take({ kind: 'unsent', ticks: {}, comments: said });
    expect(names.map(model.commentsOn)).toEqual([0, 0, 0, 2]);
    expect(model.unsent).toEqual({ files: 0, comments: 2, all: 2 });
  });

  it('is sent until the host says otherwise', () => {
    const { model } = reviewing();
    model.take({ kind: 'sending', isOn: true });
    expect(model.isSending).toBe(true);
    model.take({ kind: 'sent', marks: 0, left: 2 });
    expect(model.isSending).toBe(false);
  });

  it('has the message and the verdict that the host told, or that were written since', () => {
    const { model, tellPull } = reviewing();
    expect(model.draft).toBeUndefined();
    const draft = { turn: 1, verdict: 'approve', message: 'Well' } as const;
    model.take({ kind: 'draft', ...draft });
    expect(model.draft).toEqual(draft);
    expect(model.write(1, { message: 'Well done' })).toBe(true);
    tellPull();
    expect(model.draft).toEqual({ ...draft, message: 'Well done' });
    // It was sent, and a letter is still put together in the field from before.
    const empty = { turn: 2, verdict: 'comment', message: '' } as const;
    model.take({ kind: 'draft', ...empty });
    expect(model.write(1, { message: 'Well done!' })).toBe(false);
    expect(model.draft).toEqual(empty);
    tellPull(42);
    expect(model.draft).toBeUndefined();
    expect(model.write(2, { message: 'Well' })).toBe(false);
  });

  it('has an end that is told until the next one, and only of its pull request', () => {
    const { model, tellPull } = reviewing();
    const end = { marks: 0, left: 2, again: 45 } as const;
    const tellEnd = () => model.take({ kind: 'sent', ...end });
    tellEnd();
    model.take({ kind: 'sending', isOn: false });
    tellPull();
    expect(model.ended).toMatchObject(end);
    model.take({ kind: 'sending', isOn: true });
    expect(model.ended).toBeUndefined();
    tellEnd();
    tellPull(42);
    expect(model.ended).toBeUndefined();
    tellEnd();
    model.take({ kind: 'list', list: LIST });
    expect(model.ended).toBeUndefined();
  });

  it('is told as arrived until the form is opened again', () => {
    const { model } = reviewing();
    const told = { kind: 'problem', text: 'GitHub refused it' } as const;
    model.take({ kind: 'sent', marks: 1, left: 2, told });
    model.beginForm();
    expect(model.ended?.told).toEqual(told);
    model.take({ kind: 'sent', marks: 2, left: 0 });
    model.beginForm();
    expect(model.ended).toBeUndefined();
  });
});
