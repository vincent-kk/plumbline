// filid:contract AC-git-cancel
import { getEventListeners } from 'node:events';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leavesBehind } from '#tools/__tests__/helpers/leavesBehind';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { scrubEnvironment } from '../lib/invocation/scrubEnvironment';
import { startGit } from '../lib/process/startGit';

/** Starts Node with a script in the place of git, in `cwd`. */
const startScript = (cwd: string, script: string, signal?: AbortSignal) =>
  startGit({
    gitPath: process.execPath,
    argv: ['-e', script],
    cwd,
    env: scrubEnvironment(isolatedEnvironment()),
    signal,
  });

describe('a stop', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => {
    vi.restoreAllMocks();
    repository.dispose();
  });

  it('reaches a process that outlived git', async () => {
    const { ended, stdout, stop } = startScript(
      repository.root,
      `${leavesBehind('setTimeout(() => undefined, 60_000)')} console.log('started');`,
    );
    await new Promise((resolve) => stdout.once('data', resolve));
    await new Promise((resolve) => setTimeout(resolve, 200));
    stop();
    expect(await ended).toMatchObject({ exitCode: 0, signal: null });
  });

  it('sends no signal once all have ended, when the number may be another program', async () => {
    const { ended, stop } = startScript(repository.root, '');
    await ended;
    const kill = vi.spyOn(process, 'kill');
    stop();
    expect(kill).not.toHaveBeenCalled();
  });

  it('may come when every process of the group is gone', async () => {
    const { ended, stop } = startScript(repository.root, '');
    vi.spyOn(process, 'kill').mockImplementation(() => {
      throw Object.assign(new Error('gone'), { code: 'ESRCH' });
    });
    expect(stop).not.toThrow();
    await ended;
  });

  it('is not listened for after the end', async () => {
    const { signal } = new AbortController();
    await startScript(repository.root, '', signal).ended;
    expect(getEventListeners(signal, 'abort')).toEqual([]);
  });
});

describe('a fetch from a server that never answers', () => {
  let repository: TestRepository;
  let server: http.Server;
  let asked: Promise<void>;
  let left: Promise<void>;
  beforeEach(async () => {
    repository = TestRepository.create();
    let onLeft = () => {};
    left = new Promise((resolve) => (onLeft = resolve));
    asked = new Promise((resolve) => {
      server = http.createServer((request) => {
        request.socket.once('close', onLeft);
        resolve();
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  });
  afterEach(() => {
    server.closeAllConnections();
    server.close();
    repository.dispose();
  });
  const start = (signal?: AbortSignal) =>
    startGit({
      gitPath: 'git',
      argv: [
        'fetch',
        `http://127.0.0.1:${(server.address() as AddressInfo).port}/r.git`,
      ],
      cwd: repository.root,
      env: scrubEnvironment(isolatedEnvironment()),
      signal,
    });

  it('ends with its helper when the caller cancels', async () => {
    const stop = new AbortController();
    const { ended } = start(stop.signal);
    await asked;
    stop.abort();
    expect(await ended).toMatchObject({ cancelled: true, signal: 'SIGTERM' });
    await left;
  });

  it('ends with its helper when nobody reads on', async () => {
    const { ended, stop } = start();
    await asked;
    stop();
    expect(await ended).toMatchObject({ cancelled: false, signal: 'SIGTERM' });
    await left;
  });
});
