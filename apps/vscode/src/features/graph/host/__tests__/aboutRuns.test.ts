// filid:contract AC-graph-host-about
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { shellCommand } from '../lib/runs/shellCommand';
import { runsFixture } from './helpers/runsFixture';

const COMMAND = { argv: [], posix: 'sh', powershell: 'ps' };

describe('what can be asked for about a run', () => {
  let repository: TestRepository;
  let page: Awaited<ReturnType<typeof runsFixture>>;
  let server: http.Server | undefined;
  beforeEach(async () => {
    repository = TestRepository.create();
    for (const text of ['1', '2']) {
      repository.write('a.txt', text);
      repository.commit(`Commit ${text}`);
    }
    repository.run(['branch', 'side', 'HEAD~1']);
  });
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
    server = undefined;
    page.dispose();
    repository.dispose();
  });
  /** Adds a remote that answers so. */
  const serve = async (answer: http.RequestListener) => {
    const made = http.createServer(answer);
    server = made;
    await new Promise<void>((done) => made.listen(0, '127.0.0.1', done));
    const { port } = made.address() as AddressInfo;
    repository.run(['remote', 'add', 'o', `http://127.0.0.1:${port}/r`]);
  };
  const begin = async (operation: 'fetch' | 'switch-branch') => {
    page = await runsFixture(repository);
    const asked =
      operation === 'fetch'
        ? await page.ask('fetch', {})
        : await page.ask('switch-branch', { ref: 'refs/heads/side' });
    const preview = asked && 'preview' in asked ? asked.preview : 0;
    expect(page.start(operation, preview, {})).toBe('done');
    await expect.poll(() => page.last('step')).toBeDefined();
    return page.last('step')?.run ?? 0;
  };
  const refused = (reason: string) => ({ kind: 'refused', reason });

  it('is its end while it talks to a remote', async () => {
    await serve(() => undefined);
    const run = await begin('fetch');
    expect(page.last('step')).toMatchObject({
      ...{ canCancel: true, canForceStop: false },
    });
    expect(await page.about('force-stop', run)).toMatchObject(
      refused('no-run'),
    );
    expect(await page.about('cancel', run + 1)).toMatchObject(
      refused('no-run'),
    );
    expect(await page.about('cancel', run)).toMatchObject({ kind: 'done' });
    expect(await page.ended()).toMatchObject({ answer: { kind: 'cancelled' } });
    expect(await page.about('cancel', run)).toMatchObject(refused('no-run'));
  });

  it('is a stop by force of the step that runs', async () => {
    const started = repository.sibling('started');
    const hook = `${repository.root}/.git/hooks/post-checkout`;
    fs.mkdirSync(`${repository.root}/.git/hooks`, { recursive: true });
    const script = `#!/bin/sh\ntouch '${started}'\nwhile :; do sleep 0.05; done\n`;
    fs.writeFileSync(hook, script, { mode: 0o755 });
    const run = await begin('switch-branch');
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    expect(await page.about('cancel', run)).toMatchObject(refused('no-run'));
    expect(await page.about('force-stop', run, 'drop')).toMatchObject(
      refused('no-run'),
    );
    expect(await page.about('force-stop', run)).toMatchObject({ kind: 'done' });
    expect(await page.ended()).toMatchObject({
      answer: { kind: 'cancelled', isForced: true },
    });
  });

  it('is a terminal with the command for a lock that a stop left', async () => {
    const started = repository.sibling('started');
    const hooks = `${repository.root}/.git/hooks`;
    fs.mkdirSync(hooks, { recursive: true });
    const script = `#!/bin/sh\n: > .git/left.lock\ntouch '${started}'\nwhile :; do sleep 0.05; done\n`;
    fs.writeFileSync(`${hooks}/post-checkout`, script, { mode: 0o755 });
    const run = await begin('switch-branch');
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    await page.about('force-stop', run);
    const { answer } = (await page.ended()) ?? {};
    const command = expect.stringMatching(/^rm .*left\.lock'?$/);
    expect(answer).toMatchObject({
      ...{ kind: 'cancelled', locks: { files: [expect.any(String)], command } },
    });
    expect(await page.about('open-terminal', run)).toMatchObject({
      kind: 'done',
    });
    expect(page.host.vscode.did).toEqual([
      ['terminal', repository.root, command],
    ]);
  });

  it('stays with the run that goes on while another one is kept out', async () => {
    const started = repository.sibling('started');
    const hooks = `${repository.root}/.git/hooks`;
    fs.mkdirSync(hooks, { recursive: true });
    const script = `#!/bin/sh\ntouch '${started}'\nwhile :; do sleep 0.05; done\n`;
    fs.writeFileSync(`${hooks}/post-checkout`, script, { mode: 0o755 });
    const run = await begin('switch-branch');
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    const asked = await page.ask('push-stash', {});
    const preview = asked && 'preview' in asked ? asked.preview : 0;
    expect(page.start('push-stash', preview, {})).toBe('done');
    expect(await page.ended()).toMatchObject({
      ...{ preview, answer: { kind: 'refused', reason: 'busy' } },
    });
    expect(page.runs.count()).toBe(1);
    page.said.length = 0;
    expect(await page.about('force-stop', run)).toMatchObject({ kind: 'done' });
    expect(await page.ended()).toMatchObject({ run });
    expect(page.runs.count()).toBe(0);
  });

  it('is a terminal with the command, which the user has to start', async () => {
    await serve((_, response) =>
      response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="x"' }).end(),
    );
    const run = await begin('fetch');
    const { answer } = (await page.ended()) ?? {};
    expect(answer).toMatchObject({ kind: 'needs-input', why: 'sign-in' });
    const command = answer && 'command' in answer ? answer.command : undefined;
    expect(command).toMatch(/^git .*fetch/);
    expect(await page.about('open-terminal', run + 1)).toMatchObject(
      refused('no-run'),
    );
    // It can still be asked for after another operation.
    page.said.length = 0;
    const made = { ...page.row(0), name: 'made-meanwhile' };
    expect(await page.whole('create-branch', made, {})).toMatchObject({
      answer: { kind: 'done' },
    });
    expect(await page.about('open-terminal', run)).toMatchObject({
      kind: 'done',
    });
    expect(page.host.vscode.did).toEqual([
      ['terminal', repository.root, command],
    ]);
  });
});

describe('a command for the terminal', () => {
  it.each([
    ['/bin/zsh', 'macos', 'sh'],
    ['/usr/local/bin/pwsh', 'macos', 'ps'],
    ['/opt/homebrew/bin/fish', 'macos', 'sh'],
    ['', 'linux', 'sh'],
    ['', 'windows', 'ps'],
    [String.raw`C:\\Program Files\\PowerShell\\7\\pwsh.exe`, 'windows', 'ps'],
    [String.raw`C:\\Program Files\\Git\\bin\\bash.exe`, 'windows', 'sh'],
    [String.raw`C:\\Windows\\System32\\cmd.exe`, 'windows', 'ps'],
  ] as const)('is written for %j on %s', (shell, kind, written) => {
    expect(shellCommand(COMMAND, shell, kind)).toBe(written);
  });

  it('is not written when it holds what would start it', () => {
    const command = { argv: [], posix: "git push 'o\nrm'" };
    expect(shellCommand(command, '/bin/zsh', 'macos')).toBeUndefined();
    expect(shellCommand(command, 'pwsh', 'macos')).toBeUndefined();
  });

  it.each([
    ['git push origin fix/a-1_b.c', true],
    // The quotes of PowerShell are letters like others to it, and what stands between them is read.
    ["git push origin 'x&y'", false],
    ['git push origin %PATH%', false],
    ["Remove-Item -LiteralPath 'C:\\r\\.git\\index.lock'", false],
  ])(
    'is written for cmd only when it needs no quotes: %s',
    (powershell, isWritten) => {
      const command = { argv: [], posix: '', powershell };
      const written = shellCommand(command, 'C:\\Windows\\cmd.exe', 'windows');
      expect(written).toBe(isWritten ? powershell : undefined);
    },
  );
});
