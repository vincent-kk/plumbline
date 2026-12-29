// filid:contract AC-github-transport
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BODY_BYTES_MAX } from '#core/tools/https-request/constants/limits';
import { HTTP_LIMITS } from '../constants/api';
import { createSender } from '../lib/client/createSender';
import {
  clientSetup,
  commit,
  FIRST_TOKEN,
  REPOSITORY,
} from './helpers/clientSetup';
import { fakeGithub } from './helpers/fakeGithub';

const AUTH_REQUIRED = { ok: false, error: { kind: 'auth-required' } };

describe('the transport', () => {
  const disposables: { dispose(): void }[] = [];
  afterEach(() => disposables.splice(0).forEach((one) => one.dispose()));
  const setupOf = async (...args: Parameters<typeof clientSetup>) => {
    const setup = await clientSetup(...args);
    disposables.push(setup);
    return setup;
  };

  it('starts gh once for 20 lookups', async () => {
    const { client, ends, ghStarts } = await setupOf(() => ({ body: [] }));
    for (let n = 0; n < 20; n++) {
      await client.pullsOfCommit(REPOSITORY, commit('a'));
    }
    expect(ghStarts()).toBe(1);
    expect(ends).toHaveLength(20);
    expect(client.authSource(REPOSITORY)).toBe('gh');
  });

  it('tells which question each request was, by a name of its own', async () => {
    const { client, ends } = await setupOf(() => ({ status: 500 }));
    await client.pullsOfCommit(REPOSITORY, commit('a'));
    await client.pullsOfCommits(REPOSITORY, [commit('a')]);
    await client.pullsByNumber(REPOSITORY, [1]);
    await client.pulls(REPOSITORY, { whose: 'all', state: 'open' });
    await client.pullMarks(REPOSITORY, [1]);
    await client.openedPull(REPOSITORY, 1);
    await client.morePull(REPOSITORY, 1, { files: 'c' });
    expect(ends.map(({ question }) => question)).toEqual([
      ...['pulls-of-commit', 'pulls-of-commits', 'pulls-by-number'],
      ...['pulls', 'pull-marks', 'opened-pull', 'more-of-a-pull'],
    ]);
  });

  it('reads the token again once after a 401 and repeats the request', async () => {
    const { client, server, ghStarts } = await setupOf(({ headers }) =>
      headers.authorization === `Bearer ${FIRST_TOKEN}`
        ? { status: 401 }
        : { body: [] },
    );
    expect((await client.pullsOfCommit(REPOSITORY, commit('a'))).ok).toBe(true);
    expect(server.seen.map((one) => one.headers.authorization)).toEqual([
      'Bearer token-1',
      'Bearer token-2',
    ]);
    expect(ghStarts()).toBe(2);
  });

  it('sends nothing more after a second 401 until it is told to forget', async () => {
    const { client, server, ghStarts } = await setupOf(() => ({ status: 401 }));
    for (let n = 0; n < 3; n++) {
      expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toEqual(
        AUTH_REQUIRED,
      );
    }
    expect([server.seen.length, ghStarts()]).toEqual([2, 2]);
    expect(client.authSource(REPOSITORY)).toBeUndefined();
    client.forgetTokens();
    await client.pullsOfCommit(REPOSITORY, commit('a'));
    expect(ghStarts()).toBeGreaterThan(2);
  });

  it('sends no request without a token', async () => {
    const { client, server } = await setupOf(() => ({ body: [] }), {});
    expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toEqual(
      AUTH_REQUIRED,
    );
    expect(server.seen).toEqual([]);
  });

  it('follows a redirect to the same server with the token', async () => {
    const { client, server } = await setupOf(({ path }) =>
      path === '/repositories/1/pulls'
        ? { body: [] }
        : { status: 301, headers: { location: '/repositories/1/pulls' } },
    );
    expect((await client.pullsOfCommit(REPOSITORY, commit('a'))).ok).toBe(true);
    expect(server.seen[1]?.headers.authorization).toBe('Bearer token-1');
  });

  it.each([[301], [302], [307], [308]])(
    'sends nothing to another server that a %i names',
    async (status) => {
      const other = await fakeGithub(() => ({ body: [] }));
      disposables.push(other);
      const { client } = await setupOf(() => ({
        status,
        headers: { location: `${other.origin}/steal` },
      }));
      const failed = { kind: 'failed', reason: `status-${status}` };
      expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toEqual({
        ok: false,
        error: failed,
      });
      expect(await client.pullsOfCommits(REPOSITORY, [commit('a')])).toEqual({
        ok: false,
        error: failed,
      });
      expect(other.seen).toEqual([]);
    },
  );

  it('sends a query again only for a redirect that keeps its method', async () => {
    let status = 302;
    const { client, server } = await setupOf(({ path }) =>
      path === '/moved'
        ? { status: 500 }
        : { status, headers: { location: '/moved' } },
    );
    const ask = () => client.pullsOfCommits(REPOSITORY, [commit('a')]);
    expect(await ask()).toMatchObject({ error: { reason: 'status-302' } });
    status = 307;
    expect(await ask()).toMatchObject({ error: { reason: 'status-500' } });
    const [, first, moved] = server.seen;
    expect(moved).toMatchObject({ method: 'POST', body: first?.body });
  });

  it('gives up on an answer past the size limit', async () => {
    const { client } = await setupOf(() => ({
      body: 'x'.repeat(BODY_BYTES_MAX + 1),
    }));
    expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toMatchObject({
      error: { kind: 'failed', reason: 'EMSGSIZE' },
    });
  });

  it('gives up on a silent server, which is not a cancellation', async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => timeout(50));
    try {
      const { client } = await setupOf(() => 'never');
      expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toEqual({
        ok: false,
        error: { kind: 'failed', reason: 'ETIMEDOUT' },
      });
      expect(spy).toHaveBeenCalledWith(HTTP_LIMITS.timeoutMs);
    } finally {
      spy.mockRestore();
    }
  });

  it('ends a chain of redirects', async () => {
    const { client, server } = await setupOf(() => ({
      status: 302,
      headers: { location: '/again' },
    }));
    expect(await client.pullsOfCommit(REPOSITORY, commit('a'))).toMatchObject({
      error: { reason: 'status-302' },
    });
    expect(server.seen).toHaveLength(4);
  });

  it('sends nothing without TLS to a host other than this machine', async () => {
    const sender = createSender();
    disposables.push(sender);
    const url = new URL('http://example.invalid/');
    expect(await sender.send({ method: 'GET', url, headers: {} })).toEqual({
      ok: false,
      error: { kind: 'failed', reason: 'EPROTO' },
    });
  });
});
