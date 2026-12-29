// The messages of git, ssh and GitHub by which a failed fetch is understood. Those of ssh and
// GitHub are quoted from their documentation; no test here reaches either.
import { describe, expect, it } from 'vitest';
import { changesFailure } from '../lib/changes/changesFailure';
import { fetchFailure } from '../lib/fetch/fetchFailure';

const ID = 'd'.repeat(40);
const kindOf = (stderr: string) => {
  const failure = fetchFailure({ kind: 'fatal', code: 128, stderr });
  return typeof failure === 'string' ? failure : failure.kind;
};

describe('why a fetch failed', () => {
  it.each([
    "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
    "fatal: could not read Password for 'https://u@github.com': terminal prompts disabled",
    "fatal: Authentication failed for 'https://github.com/o/r.git/'",
    "fatal: unable to access 'https://github.com/o/r.git/': The requested URL returned error: 403",
    "fatal: repository 'https://github.com/o/r.git/' not found",
    'git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.',
    'Received disconnect from 1.2.3.4 port 22:2: Too many authentication failures',
    'ERROR: Repository not found.\nfatal: Could not read from remote repository.',
    "ERROR: The 'o' organization has enabled or enforced SAML SSO.",
  ])('is the sign-in of git: %s', (stderr) => {
    expect(kindOf(stderr)).toBe('git-sign-in');
  });

  it('is a host key ssh does not know, unless the key has changed or was revoked', () => {
    const failed =
      'Host key verification failed.\nfatal: Could not read from remote repository.';
    expect(kindOf(failed)).toBe('git-host-key');
    // The contents a partial clone lacks are fetched while the diff is read.
    expect(
      changesFailure({ kind: 'fatal', code: 128, stderr: failed }),
    ).toEqual({ kind: 'git-host-key' });
    const changed = '@  WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!  @';
    expect(kindOf(`${changed}\n${failed}`)).toBe('fetch-failed');
    for (const revoked of [
      '@       WARNING: REVOKED HOST KEY DETECTED!               @',
      'Host key ED25519 SHA256:abc revoked by file /home/a/.ssh/revoked',
      'Error checking host key ED25519 SHA256:abc in revoked keys file /a: No such file',
    ]) {
      expect(kindOf(`${revoked}\n${failed}`)).toBe('fetch-failed');
    }
  });

  it.each([
    `fatal: remote error: upload-pack: not our ref ${ID}`,
    `error: Server does not allow request for unadvertised object ${ID}`,
  ])('is a refused id: %s', (stderr) => {
    expect(kindOf(stderr)).toBe('id-refused');
  });

  it.each([
    "fatal: unable to access 'https://github.com/o/r.git/': Could not resolve host: github.com",
    "fatal: unable to access 'https://github.com/o/r.git/': The requested URL returned error: 500",
    "fatal: couldn't find remote ref refs/pull/7/head",
    'fatal: early EOF',
  ])('is told as nothing more: %s', (stderr) => {
    expect(kindOf(stderr)).toBe('fetch-failed');
  });
});
