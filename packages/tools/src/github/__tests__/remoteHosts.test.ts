// filid:contract AC-github-remote-hosts
import { describe, expect, it } from 'vitest';
import { registeredHosts } from '../lib/remote/registeredHosts';
import { identifyRemote } from '../lib/remote/identifyRemote';
import { parseRemoteAddress } from '../lib/remote/parseRemoteAddress';

const identify = (
  address: string,
  enterpriseHosts: string[] = [],
  sshHostAliases: Record<string, string> = {},
) =>
  identifyRemote(parseRemoteAddress(address), {
    enterpriseHosts,
    sshHostAliases,
  });
const supported = (host: string, kind: 'github' | 'enterprise') => ({
  support: 'supported',
  repository: { host, kind, owner: 'o', repo: 'r' },
});

describe('registered hosts and aliases', () => {
  it('knows the three names of github.com as one host', () => {
    for (const host of ['github.com', 'www.github.com', 'ssh.github.com']) {
      expect(identify(`https://${host}/o/r`), host).toEqual(
        supported('github.com', 'github'),
      );
    }
  });

  it('takes a host for Enterprise only when it is registered, in any case', () => {
    expect(identify('https://GHE.example/o/r')).toEqual({
      support: 'unsupported-host',
      host: 'ghe.example',
    });
    expect(identify('https://GHE.example/o/r', [' Ghe.Example '])).toEqual(
      supported('ghe.example', 'enterprise'),
    );
  });

  it('compares a web address with its port, and drops the default port', () => {
    const registered = ['ghe.example:8443'];
    expect(identify('https://ghe.example:8443/o/r', registered)).toEqual(
      supported('ghe.example:8443', 'enterprise'),
    );
    expect(identify('https://ghe.example/o/r', registered)).toEqual({
      support: 'unsupported-host',
      host: 'ghe.example',
    });
    expect(identify('https://ghe.example:443/o/r', ['ghe.example'])).toEqual(
      supported('ghe.example', 'enterprise'),
    );
    expect(identify('https://ghe.example:9443/o/r', ['ghe.example'])).toEqual({
      support: 'unsupported-host',
      host: 'ghe.example:9443',
    });
  });

  it('compares an SSH address by name, whatever its port', () => {
    for (const address of [
      'git@ghe.example:o/r.git',
      'ssh://git@ghe.example:2222/o/r.git',
    ]) {
      expect(identify(address, ['ghe.example:8443']), address).toEqual(
        supported('ghe.example:8443', 'enterprise'),
      );
    }
  });

  it('does not guess between two ports registered for one SSH host', () => {
    expect(
      identify('git@ghe.example:o/r.git', ['ghe.example', 'ghe.example:8443']),
    ).toEqual({ support: 'unsupported-host', host: 'ghe.example' });
  });

  it('resolves an SSH alias to github.com or a registered host', () => {
    expect(identify('git@Work:o/r.git', [], { work: 'GitHub.com' })).toEqual(
      supported('github.com', 'github'),
    );
    expect(
      identify('git@work:o/r.git', ['ghe.example:8443'], {
        work: 'ghe.example:8443',
      }),
    ).toEqual(supported('ghe.example:8443', 'enterprise'));
  });

  it('refuses an alias to a host that is not registered, and leaves an unmapped one open', () => {
    expect(
      identify('git@work:o/r.git', [], { work: 'gitlab.example' }),
    ).toEqual({ support: 'unsupported-host', host: 'gitlab.example' });
    expect(identify('git@work:o/r.git', [], { other: 'github.com' })).toEqual({
      support: 'unresolved-alias',
      host: 'work',
    });
    expect(identify('git@constructor:o/r.git')).toEqual({
      support: 'unresolved-alias',
      host: 'constructor',
    });
  });

  it('applies an alias to SSH only, and never to github.com', () => {
    expect(identify('https://work/o/r', [], { work: 'github.com' })).toEqual({
      support: 'unsupported-host',
      host: 'work',
    });
    expect(
      identify('git@github.com:o/r', ['ghe.example'], {
        'github.com': 'ghe.example',
      }),
    ).toEqual(supported('github.com', 'github'));
  });

  it('ignores a registered host that cannot be an address', () => {
    expect(identify('git@a.example:o/r', ['a.example:99999'])).toEqual({
      support: 'unresolved-alias',
      host: 'a.example',
    });
  });

  it('knows a tenant of ghe.com by its own SSH user, when it is registered', () => {
    const address = 'acme@acme.ghe.com:o/r.git';
    expect(identify(address, ['acme.ghe.com'])).toEqual(
      supported('acme.ghe.com', 'enterprise'),
    );
    expect(identify(address).support).toBe('unresolved-alias');
  });

  it('takes no lookalike and no path above the owner for a repository', () => {
    for (const [address, support] of [
      ['https://evilgithub.com/o/r', 'unsupported-host'],
      ['git@evilgithub.com:o/r', 'unresolved-alias'],
      ['https://github.com/%2e%2e/r', 'not-github'],
      ['https://github.com/o/...git', 'not-github'],
    ] as const) {
      expect(identify(address).support, address).toBe(support);
    }
  });

  it('drops the default port of a registered host', () => {
    for (const address of ['https://a.example/o/r', 'git@a.example:o/r']) {
      expect(identify(address, ['a.example:443']), address).toEqual(
        supported('a.example', 'enterprise'),
      );
    }
  });

  it('lists a host written twice once', () => {
    expect(registeredHosts(['a.example', 'A.example:443']).hosts).toEqual([
      'a.example',
    ]);
  });

  it('ignores a registered name under ghe.com that is no tenant', () => {
    for (const host of [
      'ghe.com',
      'api.ghe.com',
      'a.b.ghe.com',
      'a.ghe.com:8443',
    ]) {
      expect(identify(`https://${host}/o/r`, [host]).support, host).toBe(
        'unsupported-host',
      );
    }
  });
});
