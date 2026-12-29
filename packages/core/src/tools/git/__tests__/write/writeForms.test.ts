// filid:contract AC-git-write-forms
import { describe, expect, it } from 'vitest';
import type { WriteCall } from '../../types/writeCall';
import { buildWriteInvocation } from '../../lib/write/invocation/buildWriteInvocation';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const C = 'c'.repeat(64);
const X = 'refs/heads/x';
const text = (bytes?: Uint8Array) => Buffer.from(bytes ?? []).toString();

/** Each call with the words git gets for it. */
const LOCAL: [WriteCall, string][] = [
  [
    { form: 'switch', name: 'x' },
    'switch --no-guess --no-overwrite-ignore --end-of-options x',
  ],
  [
    { form: 'switch-detach', id: A },
    `switch --detach --no-overwrite-ignore ${A}`,
  ],
  [
    { form: 'switch-create', newName: 'x', start: { id: A } },
    `switch --no-overwrite-ignore -c x --no-track ${A}`,
  ],
  [
    {
      ...{ form: 'switch-create', newName: 'x' },
      start: { follows: 'refs/remotes/o/x' },
    },
    'switch --no-overwrite-ignore -c x --track refs/remotes/o/x',
  ],
  [
    { form: 'branch-create', newName: 'x', id: A },
    `branch --end-of-options x ${A}`,
  ],
  [
    { form: 'branch-rename', name: '-d', newName: 'y' },
    'branch -m --end-of-options -d y',
  ],
  [
    { form: 'branch-delete', name: 'x', force: false },
    'branch -d --end-of-options x',
  ],
  [
    { form: 'branch-delete', name: 'x', force: true },
    'branch -D --end-of-options x',
  ],
  [
    { form: 'merge', id: A, message: 'M' },
    `merge --no-edit --no-log --no-overwrite-ignore --message=M ${A}`,
  ],
  [
    { form: 'merge', id: A, message: '-m', fastForward: 'never' },
    `merge --no-edit --no-log --no-overwrite-ignore --no-ff --message=-m ${A}`,
  ],
  [
    { form: 'merge', id: A, message: 'M', fastForward: 'only' },
    `merge --no-edit --no-log --no-overwrite-ignore --ff-only --message=M ${A}`,
  ],
  [
    { form: 'merge', id: A, message: 'M', fastForward: 'allow' },
    `merge --no-edit --no-log --no-overwrite-ignore --ff --message=M ${A}`,
  ],
  [{ form: 'rebase', onto: A, after: B }, `rebase --onto ${A} ${B}`],
  [
    { form: 'rebase', onto: A, after: B, keepsMerges: true },
    `rebase --rebase-merges --onto ${A} ${B}`,
  ],
  [{ form: 'reset', mode: 'soft', id: A }, `reset --soft ${A} --`],
  [{ form: 'reset', mode: 'mixed', id: A }, `reset --mixed ${A} --`],
  [{ form: 'reset', mode: 'hard', id: C }, `reset --hard ${C} --`],
  [{ form: 'cherry-pick', id: A }, `cherry-pick ${A}`],
  [{ form: 'revert', id: A }, `revert --no-edit ${A}`],
  [
    { form: 'sequence', command: 'cherry-pick', action: 'abort' },
    'cherry-pick --abort',
  ],
  [
    { form: 'sequence', command: 'rebase', action: 'continue' },
    'rebase --continue',
  ],
  [{ form: 'tag-create', newName: 'v', id: A }, `tag --end-of-options v ${A}`],
  [
    { form: 'tag-create', newName: 'v', id: A, message: '' },
    `tag -a --cleanup=whitespace --message= --end-of-options v ${A}`,
  ],
  [{ form: 'tag-delete', name: '-d' }, 'tag -d --end-of-options -d'],
  [{ form: 'stash-push', includesUntracked: false }, 'stash push'],
  [
    { form: 'stash-push', includesUntracked: true, message: 'm' },
    'stash push --include-untracked --message=m',
  ],
  [{ form: 'refresh-index' }, 'update-index -q --refresh'],
  [{ form: 'stash-apply', id: A }, `stash apply ${A}`],
  [{ form: 'stash-drop', index: 1 }, 'stash drop refs/stash@{1}'],
  [{ form: 'stash-branch', newName: 'x', id: A }, `stash branch x ${A}`],
  [
    { form: 'move-branch', ref: X, to: A, from: B, reason: 'why' },
    `update-ref --create-reflog -m why ${X} ${A} ${B}`,
  ],
  [
    { form: 'forget-remote-branch', ref: 'refs/remotes/o/x', expected: A },
    `update-ref -d refs/remotes/o/x ${A}`,
  ],
];
const COMPUTE: [WriteCall, string][] = [
  [
    { form: 'merge-trees', base: A, ours: B, theirs: A },
    `--no-replace-objects merge-tree --write-tree -z --name-only --no-messages --merge-base=${A} ${B} ${A}`,
  ],
  [{ form: 'merge-title', id: A, name: 'x' }, 'fmt-merge-msg'],
];
const NETWORK: [WriteCall, string][] = [
  [{ form: 'fetch' }, 'fetch --all'],
  [{ form: 'fetch', remote: 'o' }, 'fetch o'],
  [{ form: 'fetch-told', remote: 'o' }, 'fetch --porcelain --verbose o'],
  [{ form: 'remote-ref', remote: 'o', ref: X }, `ls-remote o ${X}`],
  [
    { form: 'remote-ref', remote: 'o', ref: 'refs/pull/5/head' },
    'ls-remote o refs/pull/5/head',
  ],
  [
    { form: 'push', remote: 'o', from: X, to: X },
    `push --porcelain o ${X}:${X}`,
  ],
  [
    {
      ...{ form: 'push', remote: 'o', from: X, to: X },
      ...{ setsUpstream: true, force: { expected: A } },
    },
    `push --porcelain --set-upstream --force-with-lease=${X}:${A} o ${X}:${X}`,
  ],
  [
    { form: 'push', remote: 'o', from: X, to: X, force: 'always' },
    `push --porcelain --force o ${X}:${X}`,
  ],
  [{ form: 'push-delete', remote: 'o', ref: X }, `push --porcelain o :${X}`],
  [
    { form: 'push-delete', remote: 'o', ref: X, expected: A },
    `push --porcelain --force-with-lease=${X}:${A} o :${X}`,
  ],
];

describe('the words of a write', () => {
  it.each([
    ['local', LOCAL],
    ['compute', COMPUTE],
    ['network', NETWORK],
  ] as const)('are those of the table, in a %s step', (step, rows) => {
    for (const [call, words] of rows) {
      const invocation = buildWriteInvocation(call);
      expect(invocation.argv.join(' ')).toBe(words);
      expect(invocation.step, words).toBe(step);
      const english = step === 'network' ? { LANGUAGE: 'en' } : {};
      expect(invocation.env).toEqual(english);
    }
  });

  it('give a new commit its author and its message beside them', () => {
    const call: WriteCall = {
      ...{ form: 'make-commit', tree: A, parents: [B, C], isSigned: true },
      author: { name: 'Ann', email: 'a@x', date: '17 +0900' },
      ...{ message: Buffer.from('M'), encoding: 'EUC-KR' },
    };
    expect(buildWriteInvocation(call)).toMatchObject({
      argv: `--no-replace-objects -c i18n.commitEncoding=EUC-KR commit-tree -S -p ${B} -p ${C} ${A}`.split(
        ' ',
      ),
      ...{ step: 'compute', stdin: Buffer.from('M') },
      env: {
        ...{ GIT_AUTHOR_NAME: 'Ann', GIT_AUTHOR_EMAIL: 'a@x' },
        GIT_AUTHOR_DATE: '@17 +0900',
      },
    });
    const { argv } = buildWriteInvocation({
      ...{ ...call, encoding: undefined, isSigned: false, parents: [] },
    });
    expect(argv.join(' ')).toBe(
      `--no-replace-objects -c i18n.commitEncoding=UTF-8 commit-tree ${A}`,
    );
  });

  it('tell git what a merge is of, for its title', () => {
    const titled = (more: object) =>
      text(
        buildWriteInvocation({ form: 'merge-title', id: A, name: 'x', ...more })
          .stdin,
      );
    expect(titled({})).toBe(`${A}\t\tbranch 'x' of .\n`);
    expect(titled({ of: 'tag' })).toBe(`${A}\t\ttag 'x' of .\n`);
    expect(titled({ of: 'reference', name: 'refs/pull/5/head' })).toBe(
      `${A}\t\t'refs/pull/5/head' of .\n`,
    );
    expect(titled({ address: 'https://h/r' })).toBe(
      `${A}\t\tbranch 'x' of https://h/r\n`,
    );
  });

  it.each<[string, string, readonly unknown[]]>([
    ['name', 'switch', ['', '-', 'a b', 'a..b', '@{-1}', 'x\n', 'x\0', 7]],
    [
      'newName',
      'branch-create',
      ['', '-d', '--force', 'HEAD', 'a b', 'a.lock'],
    ],
    [
      'id',
      'switch-detach',
      ['HEAD', 'abc1234', `${A} `, `${A}^`, `-${A}`, X, '0'.repeat(40)],
    ],
    ['name', 'branch-delete', ['', '/x', 'x/', 'x.', '.x', 'a^', undefined]],
    ['index', 'stash-drop', [-1, 1.5, NaN, '0', 2 ** 60]],
    ['message', 'merge', ['a\0b']],
    ['mode', 'reset', ['keep', undefined, 'constructor']],
    ['command', 'sequence', ['bisect', 'toString']],
    ['fastForward', 'merge', ['maybe', '--ff']],
    ['reason', 'move-branch', ['a\nb', 'a\0b']],
  ])('refuse a %s of %s that is none', (field, form, values) => {
    const good = {
      ...{ ref: X, to: A, from: A, reason: 'r', mode: 'hard' },
      ...{ command: 'merge', action: 'abort' },
      form,
      id: A,
      name: 'x',
      newName: 'x',
      index: 0,
      message: 'm',
    };
    const build = (value: unknown) => () =>
      // What a caller without types could pass.
      buildWriteInvocation({ ...good, [field]: value } as WriteCall);
    for (const value of values) {
      expect(build(value), String(value)).toThrow(TypeError);
    }
  });

  it('refuse a remote that reads as an option or an address, and a reference that is not whole', () => {
    const good = { form: 'push', remote: 'o', from: X, to: X } as const;
    for (const bad of [
      { remote: '--upload-pack=x' },
      { remote: 'https://h/r' },
      { remote: 'h:r' },
      { remote: '' },
      { from: 'x' },
      { from: `+${X}` },
      { to: `${X}:refs/heads/y` },
      { to: 'refs/notes/x' },
      { to: 'refs/heads/' },
      { force: { expected: 'HEAD' } },
    ]) {
      const call: WriteCall = { ...good, ...bad };
      expect(() => buildWriteInvocation(call), JSON.stringify(bad)).toThrow(
        TypeError,
      );
    }
  });

  it('refuse to ask a remote for what is no whole name there', () => {
    for (const ref of ['x', 'HEAD', '--exit-code', 'refs/', 'refs/pull/*']) {
      const call: WriteCall = { form: 'remote-ref', remote: 'o', ref };
      expect(() => buildWriteInvocation(call), ref).toThrow(TypeError);
    }
  });

  it('refuse a form that is not in the table', () => {
    for (const form of ['checkout', 'clean', 'constructor', '']) {
      // What a caller without types could pass.
      const call = { form, name: 'x' } as unknown as WriteCall;
      expect(() => buildWriteInvocation(call), form).toThrow(TypeError);
    }
  });
});
