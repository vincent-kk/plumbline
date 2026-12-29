// filid:contract AC-git-write-user
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { temporaryEnvironment } from '#tools/__tests__/helpers/temporaryEnvironment';
import { installProgram } from '#tools/__tests__/helpers/installProgram';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { testWriter } from '#tools/__tests__/helpers/testWriter';
import type { WriteRecord } from '../../lib/write/createGitWriter';
import type { WriteCall } from '../../types/writeCall';
import { hook, program } from './helpers/hook';

describe('a write as the user would do it', () => {
  let repository: TestRepository;
  let side: string;
  let merge: WriteCall;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a', '1');
    repository.commit('One');
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('b', '1');
    side = repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('c', '1');
    repository.commit('Two');
    merge = { form: 'merge', id: side, message: 'Merged' };
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    repository.dispose();
  });
  const { write } = testWriter();

  it('starts the hooks, and gives what a failing one said', async () => {
    hook(
      repository,
      'pre-merge-commit',
      'echo "the hook says 한글" >&2; exit 3',
    );
    const end = await write(repository, merge);
    expect(end).toMatchObject({
      ...{ kind: 'exited', exitCode: 1 },
      text: expect.stringContaining('the hook says 한글'),
    });
  });

  it('keeps the settings of the repository and of the environment', async () => {
    hook(repository, 'pre-merge-commit', 'exit 3');
    const folder = repository.sibling('hooks');
    fs.mkdirSync(folder);
    program(repository, 'hooks/pre-merge-commit', 'echo mine >&2');
    repository.run(['config', 'core.hooksPath', folder]);
    repository.run(['config', 'merge.ff', 'only']);
    expect(await write(repository, merge)).toMatchObject({ exitCode: 128 });
    repository.run(['config', '--unset', 'merge.ff']);
    const end = await write(repository, merge);
    expect(end).toMatchObject({ exitCode: 0, text: 'mine\n' });
    const { write: asAnn } = testWriter({ GIT_COMMITTER_NAME: 'Ann' });
    await asAnn(repository, { form: 'revert', id: repository.head() });
    await asAnn(repository, { form: 'cherry-pick', id: side });
    await asAnn(repository, {
      ...{ form: 'tag-create', newName: 'v', id: side, message: 'V' },
    });
    expect(repository.text(['cat-file', '-p', 'v'])).toContain('tagger Ann');
  });

  it('signs what the user signs', async () => {
    const signer = program(
      ...([repository, 'signer'] as const),
      'cat >/dev/null; echo "[GNUPG:] SIG_CREATED x" >&2; echo SIGNED',
    );
    repository.run(['config', 'commit.gpgSign', 'true']);
    repository.run(['config', 'gpg.program', signer]);
    await write(repository, merge);
    expect(repository.text(['cat-file', '-p', 'HEAD'])).toContain('SIGNED');
    fs.writeFileSync(signer, '#!/bin/sh\nexit 1\n');
    const before = repository.head();
    const end = await write(repository, { form: 'revert', id: before });
    expect(end).toMatchObject({ kind: 'exited' });
    expect(repository.head()).toBe(before);
  });

  it('speaks the language of the user, but English to a remote, whose hooks read all letters', async () => {
    const seen = repository.sibling('seen');
    const say = `echo "$LANGUAGE $LC_ALL" >> '${seen}'`;
    hook(repository, 'post-checkout', say);
    hook(repository, 'reference-transaction', '');
    hook(repository, 'pre-push', say);
    const server = repository.sibling('server.git');
    repository.run(['init', '-q', '--bare', server]);
    repository.run(['remote', 'add', 'o', server]);
    const environment = { LANGUAGE: 'de', LC_ALL: 'de_DE.UTF-8' };
    const { write: inGerman } = testWriter(environment);
    await inGerman(repository, { form: 'switch', name: 'side' });
    const [from, to] = ['refs/heads/side', 'refs/heads/한글'];
    const push = { form: 'push', remote: 'o', from, to } as const;
    expect(await inGerman(repository, push)).toMatchObject({ exitCode: 0 });
    expect(fs.readFileSync(seen, 'utf8')).toBe(
      'de de_DE.UTF-8\nen de_DE.UTF-8\n',
    );
  });

  it('shows no credentials in what git said or in the command it tells of', async () => {
    const records: WriteRecord[] = [];
    const onWriteEnd = (one: WriteRecord) => records.push(one);
    const { write: told } = testWriter({}, { onWriteEnd });
    hook(
      ...([repository, 'pre-merge-commit'] as const),
      'echo "https://user:hidden@h/r token=hidden" >&2; exit 1',
    );
    const address = 'https://user:hidden@h/r';
    const end = await told(repository, {
      ...{ form: 'merge', id: side, message: address },
    });
    expect(JSON.stringify([end, records])).not.toContain('hidden');
    expect(records).toEqual([
      {
        command: `git merge --no-edit --no-log --no-overwrite-ignore --message=<23 characters> ${side}`,
        ...{ step: 'local', kind: 'exited', exitCode: 1 },
        durationMs: expect.any(Number),
      },
    ]);
  });

  it('keeps the reason that a hook tells after much else, and no half of a password', async () => {
    const line = 'https://user:hidden@h.invalid/r';
    // Longer than what is kept, and cut at another place of the line each time.
    for (const extra of ['', 'x', 'xxxxxxxxxxx', 'xxxxxxxxxxxxxxxxxxx']) {
      hook(
        ...([repository, 'pre-merge-commit'] as const),
        `{ yes '${line}' | head -n 3000; printf '${extra}'; yes '${line}' | head -n 2100; printf '\\rREASON\\n'; } >&2; exit 1`,
      );
      const end = await write(repository, merge);
      expect(end).toMatchObject({ text: expect.stringMatching(/REASON\n/) });
      expect(JSON.stringify(end)).not.toMatch(/hidden|user/);
      repository.run(['merge', '--abort']);
    }
  });

  it('writes the author and the time of now, not of a commit that started the editor', async () => {
    const old = {
      ...{ GIT_AUTHOR_NAME: 'Old', GIT_AUTHOR_DATE: '1000000000 +0000' },
      ...{ GIT_AUTHOR_EMAIL: 'old@x', GIT_REFLOG_ACTION: 'old' },
      GIT_CHERRY_PICK_HELP: 'old',
    };
    repository.run(['config', 'user.name', 'Me']);
    repository.run(['config', 'user.email', 'me@x']);
    const { write: started } = testWriter({ ...old, GIT_PREFIX: '' });
    await started(repository, merge);
    const shown = repository.text([
      'log',
      '-1',
      '--format=%an %ae %at %gs',
      '-g',
    ]);
    expect(shown).toMatch(/^Me me@x 1[5-9]\d{8} merge/);
    // The same ones are the user's own wish where no git started it.
    const { write: wished } = testWriter(old);
    await wished(repository, { form: 'revert', id: side });
    expect(repository.text(['log', '-1', '--format=%an %at'])).toBe(
      'Old 1000000000',
    );
  });

  it('keeps every line of the message of a tag', async () => {
    const message = '#1 is first\n\n# and this';
    const call = { form: 'tag-create', newName: 'v', id: side } as const;
    await write(repository, { ...call, message });
    const shown = ['for-each-ref', '--format=%(contents)', 'refs/tags/v'];
    expect(repository.text(shown)).toBe(message);
  });

  it('gives all of a long answer', async () => {
    const files = Array.from({ length: 3000 }, (_, at) => `folder/file-${at}`);
    files.forEach((file) => repository.write(file, 'ours'));
    const ours = repository.commit('Ours');
    repository.run(['checkout', '-q', '--force', 'side']);
    files.forEach((file) => repository.write(file, 'theirs'));
    const theirs = repository.commit('Theirs');
    const base = repository.text(['merge-base', ours, theirs]);
    const end = await write(repository, {
      ...{ form: 'merge-trees', base, ours, theirs },
    });
    const names = end.kind === 'exited' ? Buffer.from(end.stdout) : undefined;
    expect(end).toMatchObject({ exitCode: 1 });
    expect(names?.toString().split('\0').slice(1, -1)).toEqual(
      files.toSorted(),
    );
  });

  it('says that git is not there', async () => {
    const { write: without } = testWriter({}, { gitPath: '/nowhere/git' });
    expect(await without(repository, merge)).toEqual({
      ...{ kind: 'not-started', code: 'ENOENT' },
    });
  });

  it('gives what a failed local step said on standard output alone, and never a list for a program', async () => {
    const told = 'https://me:secret@host.invalid/x is why';
    const gitPath = installProgram(
      repository.sibling('git'),
      `console.log('${told}'); process.exitCode = args.includes('revert') ? 0 : 1;`,
    );
    const { write: ask } = testWriter({}, { gitPath });
    const failed = await ask(repository, merge);
    expect(failed).toMatchObject({ exitCode: 1, text: '' });
    expect(failed).toHaveProperty('said', expect.stringMatching(/ is why$/m));
    expect(JSON.stringify({ ...failed, stdout: '' })).not.toContain('secret');
    const revert = { form: 'revert', id: side } as const;
    expect(await ask(repository, revert)).not.toHaveProperty('said');
    const ref = 'refs/heads/side';
    const push = { form: 'push-delete', remote: 'o', ref } as const;
    const pushed = await ask(repository, push);
    expect(pushed).toMatchObject({ exitCode: 1 });
    expect(pushed).not.toHaveProperty('said');
  });

  /** Runs a merge by a git that does only what the script says. */
  const runAs = async (script: string) => {
    const gitPath = installProgram(repository.sibling('git'), script);
    return testWriter({}, { gitPath }).write(repository, merge);
  };

  it('shows no half of a password where a long standard output was cut', async () => {
    // The password alone is longer than the file may be, so it is cut within that, whenever it is.
    const end = await runAs(
      `fs.writeSync(1, 'https://me:' + 'x'.repeat(17_000_000));
        process.exitCode = 1;
        setTimeout(() => fs.writeSync(1, 'SECRET@host.invalid/x\\nthe reason\\n'), 1000);`,
    );
    expect(end).toHaveProperty('said', expect.stringContaining('the reason'));
    expect(end).toHaveProperty('said', expect.not.stringContaining('SECRET'));
  });

  it('gives standard output only in the place of an empty text, and the end of it', async () => {
    const both = await runAs(
      `console.log('progress'); console.error('the reason'); process.exitCode = 1;`,
    );
    expect(both).toMatchObject({ text: 'the reason\n' });
    expect(both).not.toHaveProperty('said');
    const script = `for (let at = 0; at < 3000; at += 1) console.log('line ' + at + ' of many words');
      console.log('REASON');
      process.exitCode = 1;`;
    const said = expect.stringMatching(/REASON\n$/);
    expect(await runAs(script)).toHaveProperty('said', said);
    // The same where no file can be made, and it has pipes.
    Object.entries(temporaryEnvironment(repository.sibling('missing'))).forEach(
      ([name, value]) => vi.stubEnv(name, value),
    );
    expect(await runAs(script)).toHaveProperty('said', said);
  });
});
