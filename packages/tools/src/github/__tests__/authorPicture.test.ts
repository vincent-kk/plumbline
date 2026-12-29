// filid:contract AC-github-pictures
import { afterEach, describe, expect, it } from 'vitest';
import { noreplyPicture } from '../lib/pictures/noreplyPicture';
import { readPicture } from '../lib/pictures/readPicture';
import { clientSetup, commit, REPOSITORY } from './helpers/clientSetup';

const PICTURE = 'https://avatars.githubusercontent.com/u/1';
const ENTERPRISE = { host: 'ghe.example:8443', kind: 'enterprise' } as const;
const list = {
  associatedPullRequests: { pageInfo: { hasNextPage: false }, nodes: [] },
};
const author = (avatarUrl: unknown) => ({ ...list, author: { avatarUrl } });

describe('the picture of the author of a commit', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>> | undefined;
  afterEach(() => setup?.dispose());

  /** What the client says about commits when GitHub answers with these fields. */
  const ask = async (fields: object, errors?: readonly object[]) => {
    setup = await clientSetup(() => ({
      body: { data: { repository: fields }, ...(errors && { errors }) },
    }));
    const commits = Object.keys(fields).map((_, at) => commit(String(at + 1)));
    const answer = await setup.client.pullsOfCommits(REPOSITORY, commits);
    return answer.ok
      ? answer.value.commits.map(({ known, authorPicture }) => [
          known,
          authorPicture,
        ])
      : answer.error;
  };

  it('comes in the request for the pull requests, for each commit', async () => {
    const said = await ask({
      c0: author(`${PICTURE}?v=4`),
      c1: list,
      c2: author(null),
      c3: { ...list, author: null },
      c4: author(7),
      c5: null,
    });
    expect(said).toEqual([
      [true, PICTURE],
      [true, undefined],
      [true, undefined],
      [true, undefined],
      [true, undefined],
      [false, undefined],
    ]);
    expect(setup?.server.seen).toHaveLength(1);
    expect(setup?.server.seen[0]?.body).toContain('author { avatarUrl }');
  });

  it('fails no answer about the pull requests when GitHub refuses it', async () => {
    const about = (type: string, ...path: unknown[]) => ({
      type,
      path: ['repository', ...path],
    });
    const fields = { c0: { ...list, author: null }, c1: author(PICTURE) };
    for (const type of ['INTERNAL', 'FORBIDDEN']) {
      const refused = about(type, 'c0', 'author', 'avatarUrl');
      expect(await ask(fields, [refused]), type).toEqual([
        [true, undefined],
        [true, PICTURE],
      ]);
      setup?.dispose();
      const other = about(type, 'c0', 'associatedPullRequests');
      expect(await ask(fields, [refused, other]), type).toMatchObject({
        kind: 'failed',
      });
      setup?.dispose();
    }
  });

  it('is told apart from none when GitHub refused it', async () => {
    const refused = { type: 'INTERNAL', path: ['repository', 'c1', 'author'] };
    setup = await clientSetup(() => ({
      body: {
        data: { repository: { c0: list, c1: { ...list, author: null } } },
        errors: [refused],
      },
    }));
    const commits = [commit('1'), commit('2')];
    const answer = await setup.client.pullsOfCommits(REPOSITORY, commits);
    expect(answer.ok && answer.value.commits).toMatchObject([
      { commit: commits[0], known: true },
      { commit: commits[1], known: true, isPictureRefused: true },
    ]);
    expect(answer.ok && answer.value.commits[0]).not.toHaveProperty(
      'isPictureRefused',
    );
  });

  it('is taken from the servers of the host only, without a query', () => {
    const github = { host: 'github.com', kind: 'github' } as const;
    expect(readPicture(`${PICTURE}?s=40&v=4`, github)).toBe(PICTURE);
    for (const refused of [
      'http://avatars.githubusercontent.com/u/1',
      'https://secure.gravatar.com/avatar/abc',
      'https://github.com/u/1',
      'https://avatars.githubusercontent.com.evil.example/u/1',
      'https://x.avatars.githubusercontent.com/u/1',
      'https://avatars.githubusercontent.com:8443/u/1',
      'https://me@avatars.githubusercontent.com/u/1',
      'https://avatars.githubusercontent.com/u/e?email=a%40x.invalid',
      'https://avatars.githubusercontent.com/u/1?token=abc',
      'https://avatars.githubusercontent.com/u/1)[x](y',
      'https://avatars.githubusercontent.com/u/a@x.invalid',
      `https://avatars.githubusercontent.com/${'u'.repeat(300)}`,
      'no address',
      undefined,
    ]) {
      expect(readPicture(refused, github), refused).toBeUndefined();
    }
  });

  it('is taken of an Enterprise host and of those below it', () => {
    for (const address of [
      'https://ghe.example:8443/avatars/u/5',
      'https://avatars.ghe.example:8443/u/5',
    ]) {
      expect(readPicture(address, ENTERPRISE)).toBe(address);
    }
    for (const refused of [
      PICTURE,
      'https://ghe.example/avatars/u/5',
      'https://xghe.example:8443/avatars/u/5',
      'http://ghe.example:8443/avatars/u/5',
    ]) {
      expect(readPicture(refused, ENTERPRISE), refused).toBeUndefined();
    }
  });

  it("is made of GitHub's own no-reply address, for github.com only", () => {
    const github = { host: 'github.com', kind: 'github' } as const;
    const email = '583231+octo-cat@users.noreply.github.com';
    const made = 'https://avatars.githubusercontent.com/u/583231';
    expect(noreplyPicture(email, github)).toBe(made);
    expect(noreplyPicture(email.toUpperCase(), github)).toBe(made);
    expect(noreplyPicture(email, ENTERPRISE)).toBeUndefined();
    for (const other of [
      'octo-cat@users.noreply.github.com',
      '1+a@users.noreply.github.com.evil.example',
      'x1+a@users.noreply.github.com',
      '1+a@b@users.noreply.github.com',
      '1/../2+a@users.noreply.github.com',
      '',
    ]) {
      expect(noreplyPicture(other, github), other).toBeUndefined();
    }
  });
});
