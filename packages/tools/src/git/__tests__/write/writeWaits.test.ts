// filid:contract AC-git-write-waits
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { testWriter } from '#tools/__tests__/helpers/testWriter';
import type { WriteCall } from '../../types/writeCall';
import { hook, program } from './helpers/hook';

/** Asks in the terminal as `ssh` does: it opens the device itself. */
const ASKS = 'read answer </dev/tty || { echo "no terminal" >&2; exit 255; }';

describe('a write that would wait', () => {
  let repository: TestRepository;
  let side: string;
  let merge: WriteCall;
  let server: http.Server;
  let names: (string | undefined)[];
  /** Ends what a test has left running. */
  let over: AbortController;
  beforeEach(async () => {
    over = new AbortController();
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
    names = [];
    server = http.createServer((request, response) => {
      names.push(request.headers.authorization);
      response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="x"' }).end();
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;
    const address = `http://127.0.0.1:${port}/r.git`;
    repository.run(['remote', 'add', 'http', address]);
    repository.run(['remote', 'add', 'ssh', 'ssh://host.invalid/r.git']);
  });
  afterEach(() => {
    server.closeAllConnections();
    over.abort();
    server.close();
    repository.dispose();
  });
  /** Runs a call that has to end by itself. One that waits for somebody lasts longer than its test may, and is ended after it. */
  const byItself = async (
    call: WriteCall,
    extra: Record<string, string> = {},
  ) => {
    const end = await testWriter(extra).write(repository, call, {
      force: over.signal,
    });
    expect(end.kind).toBe('exited');
    return end.kind === 'exited' ? end : undefined;
  };

  it('fails where a name and a password are missing, and sends none', async () => {
    const end = await byItself({ form: 'fetch', remote: 'http' });
    expect(end?.exitCode).not.toBe(0);
    expect(end?.text).toContain('terminal prompts disabled');
    expect(names).toEqual([undefined]);
  });

  it('does not ask the password program of a window of VS Code, which may be gone', async () => {
    const folder = repository.sibling('extensions/git/dist');
    fs.mkdirSync(folder, { recursive: true });
    const asked = repository.sibling('asked');
    const ask = 'extensions/git/dist/askpass.sh';
    const GIT_ASKPASS = program(repository, ask, `touch '${asked}'`);
    await byItself({ form: 'fetch', remote: 'http' }, { GIT_ASKPASS });
    expect(fs.existsSync(asked)).toBe(false);
    expect(names).toEqual([undefined]);
    // The one a user chose is asked, as in a terminal.
    const own = program(repository, 'ask', `touch '${asked}'; echo me`);
    await byItself({ form: 'fetch', remote: 'http' }, { GIT_ASKPASS: own });
    expect(fs.existsSync(asked)).toBe(true);
  });

  it('fails where a program asks in the terminal', async () => {
    const ask = program(repository, 'ask', ASKS);
    const ssh = await byItself(
      ...([{ form: 'fetch', remote: 'ssh' }, { GIT_SSH: ask }] as const),
    );
    expect(ssh?.exitCode).not.toBe(0);
    expect(ssh?.text).toContain('no terminal');
    repository.run(['config', 'credential.helper', ask]);
    const helped = await byItself({ form: 'fetch', remote: 'http' });
    expect(helped?.exitCode).not.toBe(0);
    repository.run(['config', 'commit.gpgSign', 'true']);
    repository.run(['config', 'gpg.program', ask]);
    expect((await byItself(merge))?.exitCode).not.toBe(0);
  });

  it('gives a hook that reads the end of the input, and no terminal', async () => {
    hook(repository, 'pre-merge-commit', 'read answer || echo "no input" >&2');
    expect((await byItself(merge))?.text).toContain('no input');
    repository.run(['reset', '-q', '--hard', 'HEAD~1']);
    hook(repository, 'pre-merge-commit', ASKS);
    expect((await byItself(merge))?.exitCode).not.toBe(0);
  });

  /** Names an editor that waits in every place where git looks for one, and gives the environment. */
  const slowEditor = () => {
    const editor = program(repository, 'editor', 'sleep 120');
    repository.run(['config', 'core.editor', editor]);
    repository.run(['config', 'sequence.editor', editor]);
    return { GIT_EDITOR: editor, VISUAL: editor, EDITOR: editor };
  };

  it('opens no editor, also to go on after a conflict', async () => {
    const extra = slowEditor();
    repository.write('b', '2');
    repository.commit('Three');
    for (const [call, command] of [
      [merge, 'merge'],
      [{ form: 'cherry-pick', id: side }, 'cherry-pick'],
      [{ form: 'rebase', onto: side, after: side }, 'rebase'],
    ] as const) {
      const before = repository.head();
      expect((await byItself(call, extra))?.exitCode, command).not.toBe(0);
      repository.write('b', 'solved');
      repository.run(['add', 'b']);
      const goOn = { form: 'sequence', command, action: 'continue' } as const;
      expect((await byItself(goOn, extra))?.exitCode, command).toBe(0);
      repository.run(['checkout', '-q', '-B', 'main', before]);
    }
  });

  it('ends when git has ended, and leaves alone what a hook left behind', async () => {
    const [ready = '', goOn = '', late = ''] = ['ready', 'on', 'late'].map(
      (one) => repository.sibling(one),
    );
    hook(
      ...([repository, 'post-merge'] as const),
      `(touch '${ready}'; until [ -e '${goOn}' ]; do sleep 0.05; done; echo late; echo late >&2; echo more && touch '${late}') &`,
    );
    const end = await byItself(merge);
    expect(end?.exitCode).toBe(0);
    await expect.poll(() => fs.existsSync(ready)).toBe(true);
    expect(fs.existsSync(late)).toBe(false);
    // Its output is still read, so that writing does not end it.
    fs.writeFileSync(goOn, '');
    await expect.poll(() => fs.existsSync(late)).toBe(true);
  });
});
