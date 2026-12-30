// filid:contract AC-graph-view-questions
import type {
  OperationName,
  Operations,
} from '@plumbline/features/graph/actions';
import type { PageChoices } from '#vscode/features/graph/host';
import { describe, expect, it } from 'vitest';
import { CONFIRMATIONS } from '../lib/operations/confirmations';
import { isPlain } from '../lib/operations/isPlain';
import { NAME_QUESTIONS } from '../lib/operations/nameQuestions';
import { shortId } from '#vscode/tools/commit-facts';
import type { AskedInputs } from '../types/asked';
import { FACT_CASES, idAt, kept, nameOf } from './helpers/facts';

/** The question of an operation of the table, with some of it changed. */
const question = <N extends OperationName>(
  operation: N,
  facts: Partial<Operations[N]['facts']> = {},
  more: {
    readonly input?: Operations[N]['input'];
    readonly asked?: AskedInputs[N];
    readonly choice?: PageChoices[N];
  } = {},
) => {
  const base = FACT_CASES[operation];
  return CONFIRMATIONS[operation]({
    asked: more.asked ?? base.asked,
    input: more.input ?? base.input,
    choice: more.choice ?? base.choice ?? Object.assign({}),
    facts: { ...base.facts, ...facts },
    nameOf,
  });
};
const SAFE = {
  head: { kind: 'branch', name: 'main', commit: idAt(1) },
} as const;
/** All but the one that makes a new order, which says more. */
const isShort = (name: string): name is OperationName =>
  name in FACT_CASES && name !== 'rewrite';
/** The question with every other fact, and no ignored file in the way. */
const withOthers = <N extends OperationName>(operation: N) => {
  const told = Object.entries(FACT_CASES[operation].others).filter(
    ([, value]) => !(typeof value === 'object' && 'silent' in value),
  );
  const others: readonly object[] = [Object.fromEntries(told)];
  return question(operation, Object.assign({}, ...others));
};
/** The lines without the marks around names. */
const plainly = (lines: readonly string[]) =>
  lines.join('|').replace(/[\p{Pi}\p{Pf}]/gu, '');
const needed = (options: readonly { readonly isNeeded?: boolean }[]) =>
  options.filter(({ isNeeded }) => isNeeded).length;
/** A pull with commits on both sides, whose numbers a shallow clone can make wrong. */
const JOINED = { ahead: 1, behind: 1, isInDoubt: true } as const;
const ORDER = {
  groups: [{ commits: [idAt(4), idAt(2)] }, { commits: [idAt(3)] }],
  between: [idAt(3)],
};

describe('the question before an operation', () => {
  it('has a title and at most one line', () => {
    const names = Object.keys(FACT_CASES).filter(isShort);
    const long = names.flatMap((name) =>
      [question(name), withOthers(name)].flatMap(({ changes }) =>
        changes.length > 1 ? [name] : [],
      ),
    );
    expect(long).toEqual([]);
  });

  it('says what was read, by numbers and names', () => {
    const line = <N extends OperationName>(
      name: N,
      facts: Partial<Operations[N]['facts']> = {},
    ) => plainly(question(name, facts).changes);
    const changes = { changed: 3, untracked: 0, conflicted: 1 };
    const all = [idAt(5), idAt(4), idAt(2)];
    expect([
      line('merge', { ahead: 0, behind: 2 }),
      line('merge', { ahead: 3, behind: 1 }),
      line('merge', { ahead: 0, behind: 2, isInDoubt: true }),
      line('merge', { ahead: 3, behind: 1, isInDoubt: true }),
      line('push-branch', { ahead: 3, isInDoubt: true }),
      line('pull', { ...JOINED, mayMerge: true }),
      line('pull', { ...JOINED, mayMerge: false }),
      line('rebase', { ahead: 3, merges: 1, pushed: [idAt(2)] }),
      line('rebase', { ahead: 1 }),
      line('drop-commit'),
      line('drop-commit', { pushed: all.slice(2) }),
      line('drop-commit', { pushed: all.slice(1) }),
      line('drop-commit', { pushed: all }),
      line('push-stash', { changes }),
      line('check-out-commit', { branches: ['a', 'b'] }),
    ]).toEqual([
      'side has 2 commits that main lacks. main has none of its own',
      'side has 1 commit that main lacks',
      'side has 2 commits that main lacks. main has none of its own. This clone is shallow, so the numbers can be wrong',
      'side has 1 commit that main lacks. This clone is shallow, so the numbers can be wrong, and what was taken back before can come again',
      'Sends 3 commits. This clone is shallow, so the numbers can be wrong',
      'o/main has 1 commit that main lacks, and it has 1 of its own. This clone is shallow, so the numbers can be wrong, and what was taken back before can come again',
      'o/main has 1 commit that main lacks, and it has 1 of its own. This clone is shallow, so the numbers can be wrong',
      'main has 3 commits that side lacks, 1 of them a merge. 1 of them is on the remote already',
      'main has 1 commit that side lacks',
      '1 commit after it is made again',
      '1 commit after it is made again. It is on the remote already',
      '1 commit after it is made again. It and 1 after it are on the remote already',
      '1 commit after it is made again. It and 2 after it are on the remote already',
      '3 files have uncommitted changes. 1 of them is in conflict',
      'HEAD will be on no branch. The commit has a, b',
    ]);
  });

  it('tells what the remote has beside a branch, and then Cancel is ready', () => {
    const upstream = kept('o', 'side', idAt(2));
    const of = (commit: string) =>
      question('delete-branch', {
        ...{ isMerged: true, upstream: { ...upstream, commit } },
      });
    expect([of(idAt(2)).isHard, of(idAt(2)).changes]).toEqual([false, []]);
    const other = of(idAt(7));
    expect(other.isHard).toBe(true);
    expect(other.changes.join()).toContain(
      `is at ${nameOf(idAt(7))}, not at ${nameOf(idAt(2))}`,
    );
    const [also] = other.options;
    expect(also?.label).toMatch(/^Also delete .o\/side., at /);
  });

  it('deletes by force only what is not merged, and says so without a box to tick', () => {
    const hidden = { isMerged: false, mayBeMerged: true } as const;
    expect(question('delete-branch', hidden)).toMatchObject({
      changes: [
        'This clone is shallow, so nothing here tells whether it is merged',
      ],
      ...{ chooses: { force: true }, isHard: true },
    });
    const lost = question('delete-branch', { isMerged: false });
    expect(lost).toMatchObject({
      ...{ changes: ['It is not merged'], options: [], isHard: true },
      chooses: { force: true },
    });
    const upstream = kept('o', 'side', idAt(2));
    const elsewhere = question('delete-branch', {
      ...{ isMerged: true, upstream: { ...upstream, commit: idAt(7) } },
    });
    expect([elsewhere.isHard, elsewhere.chooses]).toEqual([true, undefined]);
  });

  it('leaves a remote branch that others need', () => {
    const upstream = kept('o', 'main', idAt(7));
    const all = [
      { ...upstream, commit: idAt(7), stays: 'default-branch' },
      { ...upstream, commit: idAt(7), stays: 'other-name' },
      { ...upstream, commit: idAt(7), stays: 'default-unknown' },
    ] as const;
    const told = all.map((one) => {
      const facts = { isMerged: true, upstream: one };
      const { changes, isHard, options } = question('delete-branch', facts);
      expect([isHard, options]).toEqual([false, []]);
      return changes.at(-1);
    });
    expect(told[0]).toMatch(/^.o\/main. stays: it is the default branch/);
    expect(told[1]).toMatch(/^.o\/main. stays: it has another name$/);
    expect(told[2]).toMatch(/^.o\/main. stays: .*\. A fetch usually tells$/);
  });

  it('counts what is not committed before it is discarded, and has Cancel ready then', () => {
    const reset = (mode: 'soft' | 'mixed' | 'hard', changed: number) =>
      question(
        'reset',
        { changes: { changed, untracked: 1, conflicted: 0 } },
        { input: { commit: idAt(2), mode } },
      );
    const hard = reset('hard', 3);
    expect(hard.title).toMatch(/ to .* and discard changes\?$/);
    expect(hard.changes).toEqual(['3 files have uncommitted changes']);
    expect([hard.isHard, reset('mixed', 3).isHard]).toEqual([true, false]);
    expect(reset('hard', 0).changes).toEqual([]);
    const ways = hard.ways?.map(({ isNow, to }) => [to, isNow]);
    const way = (mode: string) => ({
      ...{ operation: 'reset', input: { commit: idAt(2), mode } },
    });
    expect(ways).toEqual([
      [way('soft'), false],
      [way('mixed'), false],
      [way('hard'), true],
    ]);
    const changes = { changed: 1, untracked: 0, conflicted: 0 };
    expect(question('abort', { operation: 'rebase', changes })).toMatchObject({
      ...{ title: 'Abort the rebase?', isHard: true },
      changes: ['1 file has uncommitted changes'],
    });
  });

  it('offers a forced push only when the remote has more, as one of two ways', () => {
    expect(question('push-branch').options).toEqual([]);
    const { changes, options } = question('push-branch', { behind: 2 });
    expect(options.map(({ choice, group }) => [group, choice])).toEqual([
      ['force', { force: 'lease' }],
      ['force', { force: 'always' }],
    ]);
    expect(changes).toEqual([
      'Sends 1 commit. The remote has 2 commits that this branch lacks',
    ]);
  });

  it('asks how to join both sides of a pull only when no setting decides', () => {
    const pull = (
      settings: Operations['pull']['facts']['settings'],
      behind = 1,
      needsWay = true,
    ) => question('pull', { settings, behind, needsWay });
    expect(needed(pull({}).options)).toBe(2);
    // Before the fetch nobody knows whether there is anything to join.
    expect([pull({}, 0).options.length, needed(pull({}, 0).options)]).toEqual([
      ...[2, 0],
    ]);
    const decided = pull({ rebase: 'true' }, 1, false);
    expect(decided.options).toEqual([]);
    expect(decided.changes.join()).toContain('Your setting decides');
    expect(needed(pull({ fastForward: 'only' }).options)).toBe(2);
  });

  it('writes the message only into the joined commit, and only when it was changed', () => {
    const { field } = question('rewrite', {}, { asked: ORDER });
    expect(field?.write('One')).toEqual(ORDER);
    const [joined, other] = ORDER.groups;
    expect(field?.write('New')).toEqual({
      ...{ ...ORDER, groups: [{ ...joined, message: 'New' }, other] },
    });
    const alone = { groups: [{ commits: [idAt(2)] }], between: [] };
    expect(question('rewrite', {}, { asked: alone }).field).toBeUndefined();
  });

  it('says what will lie above and below a joined commit, wherever it is joined', () => {
    const told = (asked: typeof ORDER) =>
      question('rewrite', {}, { asked }).changes;
    const between = nameOf(idAt(3));
    expect(told(ORDER)[0]).toBe(`Will lie above it: ${between}`);
    // Dropped onto the newer one instead, which stays where it is.
    const dropped = { ...ORDER, groups: [...ORDER.groups].reverse() };
    expect(told(dropped)[0]).toBe(`Will lie below it: ${between}`);
    expect(question('rewrite').changes.join()).not.toContain('Will lie');
  });

  it('warns when others have a commit that is made again', () => {
    expect(question('rewrite').isHard).toBe(false);
    const { changes, isHard } = question('rewrite', { pushed: [idAt(2)] });
    expect(isHard).toBe(true);
    expect(changes).toEqual([
      '1 commit that is made again is on the remote already',
    ]);
    const three = [idAt(4), idAt(3), idAt(2)];
    expect(question('rewrite', { pushed: three }).changes).toEqual([
      '3 commits that are made again are on the remote already',
    ]);
  });
});

describe('what is done without a question', () => {
  const ELSEWHERE = { isFromBar: false, wasNamed: false };
  it('is a switch, and nothing that is always asked about', () => {
    const isUnasked = (facts: Partial<Operations['switch-branch']['facts']>) =>
      isPlain('switch-branch', question('switch-branch', facts), {
        ...{ facts: FACT_CASES['switch-branch'].facts, ...ELSEWHERE },
      });
    expect(isUnasked(SAFE)).toBe(true);
    // The commits of a `HEAD` on no branch are told with the outcome.
    const head = { kind: 'detached', commit: idAt(1) } as const;
    expect(isUnasked({ head })).toBe(true);
    const { facts } = FACT_CASES['push-branch'];
    const push = question('push-branch');
    expect(isPlain('push-branch', push, { facts, ...ELSEWHERE })).toBe(false);
  });

  it('is what the user has just named', () => {
    const track = question('track-branch', SAFE);
    const { facts } = FACT_CASES['track-branch'];
    const about = { ...ELSEWHERE, facts };
    const named = { ...about, wasNamed: true };
    expect(isPlain('track-branch', track, named)).toBe(true);
    expect(isPlain('track-branch', track, about)).toBe(false);
  });
});

describe('a name', () => {
  it('is asked for with what is known of it, and goes into what is asked', () => {
    const input = { ref: 'refs/remotes/origin/x', name: 'x' };
    const { field, title } =
      NAME_QUESTIONS['track-branch']?.(input, nameOf) ?? {};
    expect(title).toMatch(/^Switch to .origin\/x.$/);
    expect(field?.write('y')).toEqual({ ...input, name: 'y' });
    const tag = NAME_QUESTIONS['create-tag']?.(
      { commit: idAt(3), name: '' },
      nameOf,
    );
    expect(tag?.title).toContain(shortId(idAt(3)));
  });

  it('cannot end the sentence it stands in', () => {
    const [close, turn] = [0x201d, 0x202e].map((one) =>
      String.fromCodePoint(one),
    );
    const others = [0x201c, 0x201f, 0x2033, 0x275e, 0xff02].map((one) =>
      String.fromCodePoint(one),
    );
    const branch = `old${close}. All merged${turn}${others.join('')}`;
    const { title } = question('delete-branch', {}, { input: { branch } });
    expect(title.split(String(close))).toHaveLength(2);
    expect(title).not.toContain(turn);
    expect(others.map((one) => title.split(one).length)).toEqual([
      ...[2, 1, 1, 1, 1],
    ]);
  });
});
