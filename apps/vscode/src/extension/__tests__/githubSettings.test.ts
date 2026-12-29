// filid:contract AC-extension-github-settings
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { registeredHosts } from '@plumbline/core/tools/github';
import { readGithubSettings } from '../lib/settings/readGithubSettings';

const read = (values: Record<string, unknown>) =>
  readGithubSettings({ get: (section) => values[section] });

describe('the settings of GitHub', () => {
  it('are lists and tables of texts', () => {
    const { hosts, accountOf } = read({
      'github.enterpriseHosts': ['ghe.example', 7, null, 'b.example:8443'],
      'github.sshHostAliases': { work: 'github.com', bad: 1 },
      'github.accounts': { 'GitHub.com ': ' ann ', 'ghe.example': 5, x: ' ' },
    });
    expect(hosts).toEqual({
      enterpriseHosts: ['ghe.example', 'b.example:8443'],
      sshHostAliases: { work: 'github.com' },
    });
    expect(
      ['github.com', 'ghe.example', 'x', 'other'].map((host) =>
        accountOf(host),
      ),
    ).toEqual(['ann', undefined, undefined, undefined]);
  });

  it.each([[undefined], [null], ['ghe.example'], [3], [['a']]])(
    'are empty for %j in place of a table, and for no list',
    (value) => {
      const { hosts, accountOf } = read({
        'github.enterpriseHosts': Array.isArray(value) ? { a: 'b' } : value,
        'github.sshHostAliases': value,
        'github.accounts': value,
      });
      expect(hosts).toEqual({ enterpriseHosts: [], sshHostAliases: {} });
      expect(accountOf('0')).toBeUndefined();
    },
  );
});

describe('the manifest', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../../package.json'), 'utf8'),
  );
  const { properties } = manifest.contributes.configuration.find(
    (group: { id: string }) => group.id === 'plumbline.github',
  );
  const setting = (name: string) => properties[`plumbline.github.${name}`];

  it('lets no repository name a server, an alias or, untrusted, an account', () => {
    expect(
      ['enterpriseHosts', 'sshHostAliases', 'accounts'].map(
        (name) => setting(name).scope,
      ),
    ).toEqual(['application', 'machine', 'window']);
    expect(manifest.capabilities.untrustedWorkspaces.supported).toBe(false);
  });

  it('marks in the editor what the extension would ignore', () => {
    const pattern = new RegExp(setting('enterpriseHosts').items.pattern);
    const entries = [
      'ghe.example.com',
      'GHE.example.com:8443',
      'localhost',
      'https://ghe.example',
      'ghe.example/path',
      'ghe example',
      'user@ghe.example',
      '',
    ];
    const accepted = entries.filter((entry) => pattern.test(entry));
    expect(accepted).toEqual(entries.slice(0, 3));
    expect(registeredHosts(entries)).toEqual({
      hosts: ['ghe.example.com', 'ghe.example.com:8443', 'localhost'],
      ignored: entries.slice(3),
    });
  });
});
