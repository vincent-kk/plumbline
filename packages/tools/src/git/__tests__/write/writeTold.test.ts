// filid:contract AC-git-write-told
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installProgram } from '#tools/__tests__/helpers/installProgram';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { testWriter } from '#tools/__tests__/helpers/testWriter';
import type { WriteCall } from '../../types/writeCall';

const A = 'a'.repeat(40);
const X = 'refs/heads/x';
/** Two secrets, one of which looks like none that is known. */
const TEXT = 'Fix the login\n\npassword=hunter2 glpat-0123456789';
const BYTES = Buffer.from(TEXT);

/**
 * A call of every form with each of its fields, and the text of a user wherever one can stand. A form that is not here
 * is an error of its type.
 */
const CALLS: {
  readonly [F in WriteCall['form']]: Required<WriteCall & { readonly form: F }>;
} = {
  switch: { form: 'switch', name: 'x' },
  'switch-detach': { form: 'switch-detach', id: A },
  'switch-create': {
    ...{ form: 'switch-create', newName: 'x' },
    start: { id: A },
  },
  'branch-create': { form: 'branch-create', newName: 'x', id: A },
  'branch-rename': { form: 'branch-rename', name: 'x', newName: 'y' },
  'branch-delete': { form: 'branch-delete', name: 'x', force: true },
  merge: {
    ...{ form: 'merge', id: A, message: TEXT, fastForward: 'never' },
  },
  rebase: { form: 'rebase', onto: A, after: A, keepsMerges: true },
  reset: { form: 'reset', mode: 'hard', id: A },
  'cherry-pick': { form: 'cherry-pick', id: A },
  revert: { form: 'revert', id: A },
  sequence: { form: 'sequence', command: 'merge', action: 'abort' },
  'tag-create': { form: 'tag-create', newName: 'x', id: A, message: TEXT },
  'tag-delete': { form: 'tag-delete', name: 'x' },
  'stash-push': {
    ...{ form: 'stash-push', message: TEXT, includesUntracked: true },
  },
  'stash-apply': { form: 'stash-apply', id: A },
  'stash-drop': { form: 'stash-drop', index: 0 },
  'stash-branch': { form: 'stash-branch', newName: 'x', id: A },
  'refresh-index': { form: 'refresh-index' },
  // Its reason is a text of the caller, and none of the user.
  'move-branch': {
    ...{ form: 'move-branch', ref: X, to: A, from: A, reason: 'why' },
  },
  'forget-remote-branch': {
    ...{ form: 'forget-remote-branch', ref: 'refs/remotes/o/x', expected: A },
  },
  'merge-trees': { form: 'merge-trees', base: A, ours: A, theirs: A },
  'make-commit': {
    ...{ form: 'make-commit', tree: A, parents: [A], message: BYTES },
    ...{ encoding: 'UTF-8', isSigned: true },
    author: { name: 'Ann', email: 'ann@h.invalid', date: '1 +0000' },
  },
  'merge-title': {
    ...{ form: 'merge-title', id: A, of: 'branch', name: 'x' },
    address: 'https://h.invalid/r?token=hunter2',
  },
  fetch: { form: 'fetch', remote: 'o' },
  'fetch-told': { form: 'fetch-told', remote: 'o' },
  'remote-ref': { form: 'remote-ref', remote: 'o', ref: X },
  push: {
    ...{ form: 'push', remote: 'o', from: X, to: X },
    ...{ setsUpstream: true, force: 'always' },
  },
  'push-delete': { form: 'push-delete', remote: 'o', ref: X, expected: A },
};

describe('what a log is told of a write', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());

  /** Runs a call with a program that does nothing, and gives the command that is told of it. */
  const told = async (call: WriteCall) => {
    const commands: string[] = [];
    const { write } = testWriter(
      {},
      {
        gitPath: installProgram(repository.sibling('nothing'), ''),
        onWriteEnd: ({ command }) => commands.push(command),
      },
    );
    await write(repository, call);
    return commands.join('\n');
  };

  it.each(Object.values(CALLS))(
    'has no text that the user wrote: $form',
    async (call) => {
      const command = await told(call);
      expect(command).toMatch(/^git \S/);
      expect(command).not.toMatch(/login|hunter2|glpat|Ann/);
    },
  );

  it('has the length of a message, and the names and ids as they are', async () => {
    expect(await told(CALLS.merge)).toMatch(
      new RegExp(` --message=<${TEXT.length} characters> ${A}$`),
    );
    expect(await told(CALLS['branch-create'])).toBe(
      `git branch --end-of-options x ${A}`,
    );
  });

  it('has a name without what looks like a credential in it', async () => {
    const name = `try/ghp_${'a'.repeat(24)}`;
    expect(await told({ form: 'switch', name })).toMatch(/ try\/\*{3}$/);
  });
});
