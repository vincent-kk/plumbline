// filid:contract AC-pr-diff-fetch
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { openPullDiff } from '../lib/openPullDiff';
import { pullFixture } from './helpers/pullFixture';

const GONE = 'd'.repeat(40);
const PULL_HEAD = 'refs/pull/7/head';

describe('the commits of a pull request', () => {
  let made: ReturnType<typeof pullFixture>;
  beforeEach(() => {
    made = pullFixture();
    made.server.run(['update-ref', PULL_HEAD, made.head]);
  });
  afterEach(() => made.dispose());
  const failureOf = async (...answers: Parameters<typeof made.open>[0]) => {
    const { opened, fetches } = await made.open(answers);
    return { error: opened.ok ? undefined : opened.error, fetches };
  };

  it('come in one fetch by their ids, once, and move no reference', async () => {
    const { clone, main, head } = made;
    const before = clone.text(['for-each-ref']);
    const first = await made.open([made.facts()]);
    expect(first.fetches).toEqual([['origin', main, head]]);
    expect(first.shown).toEqual([made.facts()]);
    const again = await made.open([made.facts()]);
    expect(again.opened).toEqual(first.opened);
    expect(again.fetches).toEqual([]);
    expect(clone.text(['for-each-ref'])).toBe(before);
    expect(fs.existsSync(path.join(clone.root, '.git/FETCH_HEAD'))).toBe(false);
  });

  it('leave out what is there', async () => {
    const facts = made.facts({ base: { name: 'main', commit: made.start } });
    const { fetches } = await made.open([facts]);
    expect(fetches).toEqual([['origin', made.head]]);
  });

  it('come by the number when the server refuses an id, and no id is asked again', async () => {
    const base = { name: 'main', commit: GONE };
    const lost = made.facts({ base });
    expect(await failureOf(lost)).toEqual({
      error: { kind: 'base-not-found' },
      fetches: [
        ['origin', GONE, made.head],
        ['origin', PULL_HEAD],
      ],
    });
    const there = { name: 'main', commit: made.start };
    made.clone.run(['reflog', 'expire', '--expire=all', '--all']);
    made.clone.run(['gc', '-q', '--prune=now']);
    const { opened } = await made.open([
      made.facts({ merge: GONE, base: there }),
    ]);
    expect(opened).toMatchObject({ ok: true, value: { base: made.start } });
  });

  it('come by the number when an id has the length of another format', async () => {
    const base = { name: 'main', commit: 'd'.repeat(64) };
    const { fetches } = await failureOf(made.facts({ base }));
    expect(fetches).toEqual([['origin', PULL_HEAD]]);
  });

  it('are those of the new facts when the head moved, asked for once more', async () => {
    const old = made.facts({ head: GONE });
    const { opened, asked, shown } = await made.open([old, made.facts()]);
    expect(opened).toMatchObject({ ok: true, value: { facts: made.facts() } });
    expect(asked).toBe(2);
    expect(shown).toEqual([old, made.facts()]);
    const always = await made.open([old, old, old]);
    expect(always.opened).toEqual({
      ok: false,
      error: { kind: 'head-not-found' },
      facts: old,
    });
    expect(always.asked).toBe(2);
  });

  it('are not found when the server has not even the head by its number', async () => {
    made.server.run(['update-ref', '-d', PULL_HEAD]);
    const { error } = await failureOf(made.facts({ head: GONE }));
    expect(error).toEqual({ kind: 'fetch-failed' });
  });

  it('tell a sign-in of git from other failures, in one try and without its text', async () => {
    const seen: string[] = [];
    const web = http.createServer((request, response) => {
      seen.push(request.url ?? '');
      const status = Number(request.url?.split('/')[1]);
      response.writeHead(
        status,
        status === 401 ? { 'www-authenticate': 'Basic realm="x"' } : {},
      );
      response.end();
    });
    await new Promise<void>((done) => web.listen(0, '127.0.0.1', done));
    const { port } = web.address() as AddressInfo;
    const kinds: Record<string, unknown> = {};
    for (const status of [401, 403, 404, 500]) {
      const url = `http://user@127.0.0.1:${port}/${status}/r.git`;
      made.clone.run(['remote', 'set-url', 'origin', url]);
      const { error, fetches } = await failureOf(made.facts());
      kinds[status] = [error, fetches.length];
    }
    await new Promise((done) => web.close(done));
    const { error: unreachable, fetches } = await failureOf(made.facts());
    expect(kinds).toEqual({
      401: [{ kind: 'git-sign-in' }, 1],
      403: [{ kind: 'git-sign-in' }, 1],
      404: [{ kind: 'git-sign-in' }, 1],
      500: [{ kind: 'fetch-failed' }, 1],
    });
    expect([unreachable, fetches.length]).toEqual([
      { kind: 'fetch-failed' },
      1,
    ]);
    expect(seen.length).toBeGreaterThanOrEqual(4);
  });

  it('are not asked of a remote whose name reads as an address', async () => {
    made.pull.remote = 'a:b';
    expect(await failureOf(made.facts())).toEqual({
      error: { kind: 'fetch-failed' },
      fetches: [],
    });
  });

  it('are not fetched after a cancel, nor without facts', async () => {
    const stopped = await made.open(
      [made.facts()],
      testRunner(),
      AbortSignal.abort(),
    );
    expect(stopped.opened).toMatchObject({ error: { kind: 'cancelled' } });
    expect(stopped.fetches).toEqual([]);
    const { opened, fetches } = await made.open([]);
    expect(opened).toEqual({ ok: false, error: { kind: 'no-such-pull' } });
    expect(fetches).toEqual([]);
    for (const [failure, error] of [
      [{ kind: 'cancelled' }, { kind: 'cancelled' }],
      [
        { kind: 'auth-required' },
        { kind: 'github', failure: { kind: 'auth-required' } },
      ],
    ] as const) {
      expect(
        await openPullDiff(
          testRunner(),
          () => Promise.resolve({ ok: false, error: failure }),
          made.pull,
          () => undefined,
        ),
      ).toEqual({ ok: false, error });
    }
  });

  it('stop coming when the user cancels, which is no failure of the fetch', async () => {
    const stop = new AbortController();
    const silent = http.createServer(() => stop.abort());
    await new Promise<void>((done) => silent.listen(0, '127.0.0.1', done));
    const { port } = silent.address() as AddressInfo;
    const url = `http://127.0.0.1:${port}/r.git`;
    made.clone.run(['remote', 'set-url', 'origin', url]);
    const { opened, fetches } = await made.open(
      [made.facts()],
      testRunner(),
      stop.signal,
    );
    silent.closeAllConnections();
    silent.close();
    expect(opened).toMatchObject({ ok: false, error: { kind: 'cancelled' } });
    expect(fetches).toHaveLength(1);
  });

  it('tell the sign-in also when only the contents of a partial clone need one', async () => {
    made.dispose();
    made = pullFixture(['--filter=blob:none']);
    const web = http.createServer((_, response) =>
      response.writeHead(401, { 'www-authenticate': 'Basic realm="x"' }).end(),
    );
    await new Promise<void>((done) => web.listen(0, '127.0.0.1', done));
    const { port } = web.address() as AddressInfo;
    const { main, head, clone } = made;
    clone.run(['fetch', '-q', 'origin', main, head]);
    const url = `http://127.0.0.1:${port}/r.git`;
    clone.run(['remote', 'set-url', 'origin', url]);
    const { error, fetches } = await failureOf(made.facts());
    web.close();
    expect(error).toEqual({ kind: 'git-sign-in' });
    expect(fetches).toEqual([]);
  });

  it('bring the contents of a partial clone in one more fetch', async () => {
    made.dispose();
    made = pullFixture(['--filter=blob:none']);
    const { server, clone } = made;
    server.run(['checkout', '-q', 'work']);
    for (let at = 0; at < 20; at++) {
      server.write(`many/${at}.txt`, `${at}\n`);
    }
    const head = server.commit('Many');
    const packs = () =>
      fs
        .readdirSync(path.join(clone.root, '.git/objects/pack'))
        .filter((name) => name.endsWith('.promisor')).length;
    const before = packs();
    const { opened } = await made.open([
      made.facts({ head, files: 22, additions: 23 }),
    ]);
    expect(opened).toMatchObject({ ok: true });
    expect(opened).not.toHaveProperty('value.differs');
    expect(packs() - before).toBe(2);
  });
});
