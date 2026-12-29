// filid:contract AC-graph-view-menus
import type { OperationName } from '@plumbline/core/features/graph/actions';
import { describe, expect, it } from 'vitest';
import type { KnownPull } from '#vscode/features/graph/host';
import { PULL_TEXT } from '#vscode/tools/pull-words';
import { changesMenu } from '../lib/operations/menus/changesMenu';
import { commitMenu } from '../lib/operations/menus/commitMenu';
import { fileMenu } from '../lib/operations/menus/fileMenu';
import { compareItems } from '../lib/operations/menus/compareItems';
import { movingItems } from '../lib/operations/menus/movingItems';
import { refMenu } from '../lib/operations/menus/refMenu';
import { INPUTS } from '../lib/operations/inputs';
import { defaultRemote } from '../lib/model/defaultRemote';
import type { MenuItem } from '../types/menuItem';
import type { Target } from '../types/menuNeeds';
import type { RefLabel } from '../types/refLabel';
import { idAt, nameOf } from './helpers/facts';
import { refsAt } from './helpers/heardGraph';

const label = (
  kind: RefLabel['kind'],
  name: string,
  ref: string,
): RefLabel => ({
  ...{ kind, name, ref, icon: 'git-branch', remotes: [], told: name },
});
const asked: [OperationName, Target][] = [];
const copied: string[] = [];
const NEEDS = {
  current: 'main',
  ask: (operation: OperationName, target: Target) =>
    void asked.push([operation, target]),
  copy: (text: string) => void copied.push(text),
};
const opened: [string, number][] = [];
/** Tells of the pull request of the last menu that was drawn. */
let tellPull: (pull: KnownPull) => void = () => undefined;
const EXTRAS = {
  extra: [{ label: 'Compare' }],
  pull: {
    follow: (_: string, show: typeof tellPull) => {
      tellPull = show;
      return () => undefined;
    },
    lookUp: () => undefined,
    open: (id: string, number: number) => void opened.push([id, number]),
  },
};
const named = (items: readonly MenuItem[]) =>
  items.flatMap((item) => (item === 'line' ? [] : [item.label]));
/** The names with the lines between the groups. */
const divided = (items: readonly MenuItem[]) =>
  items.map((item) => (item === 'line' ? '-' : item.label));
/** Presses one, and gives what it opens. */
const press = (items: readonly MenuItem[], wanted: string) => {
  const item = items.find((one) => one !== 'line' && one.label === wanted);
  if (item === undefined || item === 'line') {
    return [];
  }
  item.onPress?.();
  return item.opens?.() ?? [];
};
const SIDE = label('local', 'side', 'refs/heads/side');
const row = (more = {}) => ({
  id: idAt(3),
  labels: [],
  isOwn: false,
  isStash: false,
  ...more,
});

describe('the menu of a reference', () => {
  it('has what is about it, what joins it with the current one, and its name', () => {
    const items = refMenu(SIDE, idAt(3), 'origin', NEEDS);
    const joins = ['Merge into main…', 'Rebase main onto It…'];
    expect(divided(items)).toEqual([
      ...['Switch', 'Push…', 'Rename…', 'Delete…', '-'],
      ...[...joins, '-', 'Copy Branch Name'],
    ]);
    const current = { ...SIDE, kind: 'current' } as const;
    expect(divided(refMenu(current, idAt(3), 'origin', NEEDS))).toEqual([
      ...['Push…', 'Pull…', 'Rename…', '-', 'Copy Branch Name'],
    ]);
    const tag = label('tag', 'v1', 'refs/tags/v1');
    expect(divided(refMenu(tag, idAt(3), 'origin', NEEDS))).toEqual([
      ...['Push Tag…', 'Delete Tag…', 'Delete Tag on Remote…', '-'],
      ...[...joins, '-', 'Copy Tag Name'],
    ]);
    press(items, 'Switch');
    expect(asked.at(-1)).toEqual([
      'switch-branch',
      { commit: idAt(3), ref: 'refs/heads/side', remote: 'origin' },
    ]);
  });

  it.each([
    ...(['current', 'local', 'elsewhere', 'remote'] as const).map(
      (kind) => [kind, 'Copy Branch Name'] as const,
    ),
    ...([['tag', 'Copy Tag Name']] as const),
    ...([['stash', 'Copy Stash Name']] as const),
    ...([['detached', 'Copy Name']] as const),
  ])('says for a label of the kind %s what it copies', (kind, wanted) => {
    const items = refMenu(label(kind, 'one', 'one'), idAt(3), 'origin', NEEDS);
    expect(named(items).at(-1)).toBe(wanted);
    press(items, wanted);
    expect(copied.at(-1)).toBe('one');
  });

  it('offers no switch to a branch of another worktree, and no delete', () => {
    const names = named(
      refMenu({ ...SIDE, kind: 'elsewhere' }, idAt(3), 'origin', NEEDS),
    );
    expect(names).not.toContain('Switch');
    expect(names).not.toContain('Delete…');
  });

  it('sends a tag nowhere without a remote', () => {
    const tag = label('tag', 'v1', 'refs/tags/v1');
    const [some, none] = ['origin', ''].map((remote) =>
      named(refMenu(tag, idAt(3), remote, NEEDS)),
    );
    expect((some?.length ?? 0) - (none?.length ?? 0)).toBe(2);
  });

  it('writes names as they are, whatever they hold', () => {
    const items = refMenu(SIDE, idAt(3), 'origin', {
      ...NEEDS,
      current: '$& $1',
    });
    expect(named(items)).toContain('Merge into $& $1…');
  });

  it('only copies the name of HEAD on no branch', () => {
    const items = refMenu(
      label('detached', 'HEAD', 'HEAD'),
      idAt(3),
      'origin',
      NEEDS,
    );
    expect(named(items)).toEqual(['Copy Name']);
    press(items, 'Copy Name');
    expect(copied.at(-1)).toBe('HEAD');
  });
});

describe('the menu of a commit', () => {
  it('has the menus of its references behind their names', () => {
    const items = commitMenu(
      row({ labels: [SIDE], subject: 'One' }),
      'origin',
      [],
      NEEDS,
      EXTRAS,
    );
    expect(named(press(items, 'side'))).toContain('Switch');
    press(items, 'Copy Commit Title');
    press(items, 'Copy Commit ID');
    expect(copied.slice(-2)).toEqual(['One', idAt(3)]);
  });

  it('copies no title before it was read, and drops only a commit of the branch', () => {
    const all = (isOwn: boolean) =>
      named(commitMenu(row({ isOwn }), 'origin', [], NEEDS, EXTRAS));
    expect(all(false)).not.toContain('Copy Commit Title');
    expect(
      [all(true), all(false)].map((names) =>
        names.some((one) => one.startsWith('Drop')),
      ),
    ).toEqual([true, false]);
  });

  it('has everything at once, in groups of which none is empty', () => {
    const first = [{ label: 'Move Up…' }];
    const own = { isOwn: true, subject: 'One', labels: [SIDE] };
    const items = commitMenu(row(own), 'origin', first, NEEDS, EXTRAS);
    expect(divided(items)).toEqual([
      ...['Move Up…', '-'],
      ...['Check Out Commit…', 'Create Branch…', 'Create Tag…', '-'],
      ...['Revert…', 'Drop Commit…', 'Reset main to Here…', '-'],
      ...['Compare', '-'],
      ...[
        'Open Pull Request',
        'Copy Commit ID',
        'Copy Commit Title',
        '-',
        'side',
      ],
    ]);
    const opening = items.find(
      (one) => one !== 'line' && one.label === 'Open Pull Request',
    );
    expect(opening).toMatchObject({
      ...{ icon: PULL_TEXT.open.icon, why: 'Looking up on GitHub' },
    });
    const shown: MenuItem[] = [];
    if (opening !== undefined && opening !== 'line') {
      opening.follows?.((next) => shown.push(next));
    }
    tellPull({ kind: 'number', number: 7 });
    press(shown, 'Open Pull Request #7');
    expect(opened).toEqual([[idAt(3), 7]]);
    expect(divided(commitMenu(row(), 'origin', [], NEEDS, EXTRAS))).toEqual([
      ...['Check Out Commit…', 'Create Branch…', 'Create Tag…', '-'],
      ...['Cherry-Pick…', 'Revert…', 'Reset main to Here…', '-'],
      ...['Compare', '-', 'Open Pull Request', 'Copy Commit ID'],
    ]);
  });

  it('is that of the stash for a stash', () => {
    const stash = label('stash', 'stash@{0}', idAt(3));
    const items = commitMenu(
      row({ labels: [stash], isStash: true }),
      'origin',
      [],
      NEEDS,
      EXTRAS,
    );
    expect(items).toHaveLength(refMenu(stash, idAt(3), 'origin', NEEDS).length);
    expect(named(items)).not.toContain('Copy Commit ID');
    expect(named(items)).not.toContain('Open Pull Request');
    expect(named(changesMenu(NEEDS))).not.toContain('Open Pull Request');
  });

  it('is about what is not committed on the row above', () => {
    expect(named(changesMenu(NEEDS)).length).toBeGreaterThan(0);
    press(changesMenu(NEEDS), named(changesMenu(NEEDS))[0] ?? '');
    expect(asked.at(-1)?.[0]).toBe('push-stash');
  });
});

describe('what moves commits', () => {
  const items = (rows: readonly number[]) =>
    named(
      movingItems([1, 2, 4], rows, {
        onMove: () => undefined,
        onSquash: () => undefined,
        commandKey: 'Ctrl',
      }),
    );

  it('is offered as far as it can be done', () => {
    const note = 'Press with Shift or Ctrl to pick more commits';
    expect([[1], [2], [4], [3]].map(items)).toEqual([
      ['Move Down…', note],
      ['Move Up…', 'Move Down…', note],
      ['Move Up…', note],
      [],
    ]);
    expect(items([1, 2])).toEqual(['Squash 2 Commits…', 'Move Down…']);
    // Those that lie apart are joined; they have no one place to move from.
    expect(items([1, 4])).toEqual(['Squash 2 Commits…']);
    expect(items([1, 3])).toEqual([]);
  });
});

describe('the menu of a changed file', () => {
  it('tells which version it opens, and leaves out what a submodule cannot have', () => {
    const acts: string[] = [];
    const of = (status: 'modified' | 'deleted', canCompare = true) =>
      fileMenu({ canCompare, status }, (act) => void acts.push(act));
    const [change, whole, path] = [
      ...['Open Change', 'Open File at This Commit', 'Copy Path'],
    ];
    expect(named(of('modified'))).toEqual([change, whole, path]);
    const before = 'Open File Before This Commit';
    expect(named(of('deleted'))).toEqual([change, before, path]);
    expect(named(of('modified', false))).toEqual([path]);
    named(of('modified')).forEach((one) => press(of('modified'), one));
    expect(acts).toEqual(['open-change', 'open-file', 'copy-path']);
  });
});

describe('comparing', () => {
  it('takes one commit after the other, and never one with itself', () => {
    const told: string[] = [];
    const needs = {
      onMark: (id: string) => void told.push(`mark ${id}`),
      onCompare: (id: string, other: string) =>
        void told.push(`compare ${id} ${other}`),
      nameOf,
    };
    expect(named(compareItems(idAt(3), needs))).toEqual(['Select for Compare']);
    const items = compareItems(idAt(3), { ...needs, marked: idAt(4) });
    expect(named(items)).toEqual([
      ...[`Compare with ${nameOf(idAt(4))}`, 'Select for Compare'],
    ]);
    named(items).forEach((one) => press(items, one));
    expect(told).toEqual([`compare ${idAt(3)} ${idAt(4)}`, `mark ${idAt(3)}`]);
    const own = compareItems(idAt(3), { ...needs, marked: idAt(3) });
    expect(named(own)).toEqual(['Select for Compare']);
  });
});

describe('what is asked with', () => {
  it('names a new local branch as the remote one, whatever the remote is called', () => {
    const at = {
      commit: '',
      ref: 'refs/remotes/my/fork/feature/x',
      remote: 'my/fork',
    };
    expect(INPUTS['track-branch'](at)).toEqual({
      ref: at.ref,
      name: 'feature/x',
    });
  });

  it('sends a tag to the remote of the current branch, else to the first', () => {
    const refs = refsAt(1);
    expect([defaultRemote(refs, ['a', 'b']), defaultRemote(refs, [])]).toEqual([
      'a',
      '',
    ]);
    const [main] = refs.branches;
    const there = {
      ref: 'refs/remotes/b/main',
      remote: 'b',
      name: 'main',
      commit: idAt(1),
      committedAt: 0,
    };
    const following = (remote: string) => ({
      ...refs,
      remoteBranches: [there],
      branches: main
        ? [
            {
              ...main,
              upstream: {
                ref: there.ref,
                there: { remote, ref: 'refs/heads/main' },
              },
            },
          ]
        : [],
    });
    expect(defaultRemote(following('b'), ['a', 'b'])).toBe('b');
    // The name here can begin with that of another remote.
    expect(defaultRemote(following('a'), ['b', 'a'])).toBe('a');
  });
});
