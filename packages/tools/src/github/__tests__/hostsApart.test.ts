// filid:contract AC-github-hosts-apart
import { afterEach, describe, expect, it } from 'vitest';
import { createGithubClient } from '../lib/client/createGithubClient';
import type { GithubRepository } from '../types/remote';
import { clientSetup, commit } from './helpers/clientSetup';
import { fakeGh } from './helpers/fakeGh';
import { fakeGithub } from './helpers/fakeGithub';

const HOSTS = ['a.example', 'a.example:8443', 'b.example'];
const repositoryOn = (host: string): GithubRepository => ({
  host,
  kind: 'enterprise',
  owner: 'o',
  repo: 'r',
});

describe('one client for several hosts', () => {
  const disposables: { dispose(): void }[] = [];
  afterEach(() => disposables.splice(0).forEach((one) => one.dispose()));

  it('sends to each host and port only the token gh gave for it', async () => {
    const gh = fakeGh({
      tokens: Object.fromEntries(HOSTS.map((host) => [host, `for-${host}`])),
    });
    gh.onPath();
    disposables.push(gh);
    const servers = await Promise.all(
      HOSTS.map(async (host) => {
        const server = await fakeGithub(({ method }) => ({
          body: method === 'GET' ? [] : { data: { repository: { c0: null } } },
        }));
        disposables.push(server);
        return { host, server };
      }),
    );
    const client = createGithubClient({
      gh: gh.options(),
      builtIn: {
        readSession: async () => undefined,
        enterpriseServers: () => [],
      },
      accountOf: () => undefined,
      addressesOf: ({ host }) => {
        const found = servers.find((one) => one.host === host);
        if (found === undefined) {
          throw new Error('no such host in this test');
        }
        return found.server.addresses;
      },
    });
    disposables.push(client);
    const answers = await Promise.all(
      [...HOSTS, ...HOSTS].flatMap((host) => [
        client.pullsOfCommit(repositoryOn(host), commit('a')),
        client.pullsOfCommits(repositoryOn(host), [commit('a')]),
      ]),
    );
    expect(answers.every((one) => one.ok)).toBe(true);
    for (const { host, server } of servers) {
      expect(server.seen.map((one) => one.headers.authorization)).toEqual(
        Array(4).fill(`Bearer for-${host}`),
      );
    }
    expect(gh.calls()).toHaveLength(HOSTS.length);
  });

  it('takes a server for one of the user when gh gives a token for it, and for nothing else', async () => {
    const names = ['A.example', 'a.example:8443', 'unknown.example'];
    // gh itself takes these for another host, and gives the token of that.
    const others = [
      ...['gist.github.com', 'github.com', 'x.github.localhost'],
      ...['x.acme.ghe.com', 'a/b'],
    ];
    const setup = await clientSetup(() => ({ body: [] }), {
      tokens: Object.fromEntries(
        ['a.example', 'a.example:8443', ...others].map((host) => [host, host]),
      ),
    });
    disposables.push(setup);
    const { client, ghStarts, server } = setup;
    const answers = [];
    for (const host of [...names, ...others]) {
      answers.push(await client.isSignedInTo(host));
    }
    expect(answers).toEqual([true, true, false, ...others.map(() => false)]);
    expect(ghStarts()).toBe(names.length);
    // The token is kept for the lookup that follows.
    await client.pullsOfCommit(repositoryOn('a.example'), commit('a'));
    expect(ghStarts()).toBe(names.length);
    expect(server.seen.map((one) => one.headers.authorization)).toEqual([
      'Bearer a.example',
    ]);
  });
});
