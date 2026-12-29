// filid:contract AC-commit-message-names
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readNewFile } from '../lib/changes/readNewFile';
import { isNamed } from '../lib/names/isNamed';
import { messageSetup } from './helpers/messageSetup';

const RULES = ['.env', '.env.*', '*.pem', 'id_rsa*', '!.env.example'];
/** Of names that a sandbox lets a test write. */
const PRIVATE = ['private.*', '!private.example'];
const TOKEN = `ghp_${'a1B2'.repeat(9)}`;

it.each<[readonly string[], string, boolean]>([
  [RULES, '.env', true],
  [RULES, 'deep/down/.ENV.local', true],
  [RULES, 'deep/.env.example', false],
  [RULES, '.env/config', true],
  [RULES, 'env', false],
  [RULES, 'a.pem.txt', false],
  [RULES, 'keys/server.pem', true],
  [['config/*.json'], 'config/a.json', true],
  [['config/*.json'], 'config/deep/a.json', false],
  [['config/*.json'], 'other/config/a.json', false],
  [['config/**'], 'config/deep/a.json', true],
  [['**/keys/*'], 'keys/a', true],
  [['**/keys/*'], 'a/b/keys/c', true],
  [['/a.txt'], 'a.txt', true],
  [['/secret/'], 'secret/deep/a', true],
  [['private/'], 'x/private/a', true],
  [['비밀/'.normalize('NFC')], '비밀/a'.normalize('NFD'), true],
  [['비밀/'.normalize('NFD')], '비밀/a'.normalize('NFC'), true],
  [['a?.(x)'], 'ab.(x)', true],
  [['*', '!*.md'], 'a.md', false],
  [['!a', 'a'], 'a', true],
  [['**/a'], 'ba', false],
  [['a/**/b'], 'a/b', true],
  [['a/**/b'], 'a/x/y/b', true],
  [['a/**/b'], 'a/xb', false],
  [[`${'*a'.repeat(40)}b`], 'a'.repeat(4_000), false],
  [['', ' ', '!'], 'a', false],
  [[], 'a', false],
])('the rules %j name %s: %s', (rules, name, expected) => {
  expect(isNamed(rules, name)).toBe(expected);
});

it('a rule names a place also with the signs that Windows puts between folders', () => {
  const rules = [String.raw`config\*.json`];
  expect(isNamed(rules, 'config/a.json', 'windows')).toBe(true);
  // Elsewhere it is a letter of a name.
  expect(isNamed(rules, 'config/a.json', 'linux')).toBe(false);
  expect(isNamed(rules, String.raw`config\a.json`, 'linux')).toBe(true);
});

describe('a file whose content is withheld', () => {
  let made: ReturnType<typeof messageSetup>;
  beforeEach(() => (made = messageSetup()));
  afterEach(() => made.repository.dispose());

  it.each([true, false])(
    'is sent by its name and counts: staged %s',
    async (isStaged) => {
      const { asked, changes, files, repository, write } = made;
      repository.write('private.ini', 'FORMER=1\n');
      repository.commit('Begin');
      repository.write('private.ini', 'FORMER=2\n');
      repository.write('app/private.local', 'HIDDEN\n');
      repository.write('app/private.example', 'SHOWN\n');
      if (isStaged) {
        repository.run(['add', '-A']);
      }
      const end = await write({ namesOnly: PRIVATE });
      // An untracked file comes after the changed ones.
      const names = end.ok ? [...end.value.namesOnly].sort() : [];
      expect(names).toEqual(['app/private.local', 'private.ini']);
      expect(end).toMatchObject({ value: { shortened: [] } });
      expect(files()).toContain(
        'modified private.ini +1 -1 (content withheld)',
      );
      expect(Object.keys(changes())).toEqual(['app/private.example']);
      expect(asked[0]?.text).not.toMatch(/FORMER|HIDDEN/);
    },
  );

  it('is so by its former name as well', async () => {
    const { asked, repository, write } = made;
    repository.write('private.ini', 'A=1\nB=2\nC=3\nD=4\n');
    repository.commit('Begin');
    repository.run(['mv', 'private.ini', 'settings']);
    fs.appendFileSync(path.join(repository.root, 'settings'), 'E=5\n');
    repository.run(['add', '-A']);
    expect(await write({ namesOnly: PRIVATE })).toMatchObject({
      value: { namesOnly: ['settings'] },
    });
    expect(asked[0]?.text).not.toContain('E=5');
  });

  it('is so under any new name when it was moved without being staged', async () => {
    const { asked, files, repository, write } = made;
    repository.write('private.ini', 'HIDDEN=1\n');
    repository.write('a.txt', '1\n');
    repository.commit('Begin');
    const at = (name: string) => path.join(repository.root, name);
    fs.renameSync(at('private.ini'), at('settings'));
    repository.write('a.txt', '2\n');
    expect(await write({ namesOnly: PRIVATE })).toMatchObject({
      value: { namesOnly: ['private.ini', 'settings'] },
    });
    expect(files()).toContain('added settings (content withheld)');
    expect(asked[0]?.text).toContain('+2');
    expect(asked[0]?.text).not.toContain('HIDDEN');
  });

  it.each<[string, (repository: TestRepository) => void]>([
    [
      'git was told of the new name',
      (one) => one.run(['add', '-N', 'settings']),
    ],
    [
      'a link stands in its place',
      (one) => fs.symlinkSync('settings', path.join(one.root, 'private.ini')),
    ],
  ])('is so when it was moved and %s', async (_, act) => {
    const { asked, repository, write } = made;
    repository.write('private.ini', 'HIDDEN=1\n');
    repository.commit('Begin');
    fs.rmSync(path.join(repository.root, 'private.ini'));
    // So much is new that git does not see a move.
    repository.write('settings', `HIDDEN=1\n${'more\n'.repeat(12)}`);
    act(repository);
    expect((await write({ namesOnly: PRIVATE })).ok).toBe(true);
    expect(asked[0]?.text).toContain('settings');
    expect(asked[0]?.text).not.toContain('HIDDEN');
  });

  it.each([true, false])(
    'is no text or no file: staged %s',
    async (isStaged) => {
      const { changes, files, repository, write } = made;
      const at = (name: string) => path.join(repository.root, name);
      repository.write('a.txt', '1\n');
      repository.commit('Begin');
      fs.writeFileSync(repository.sibling('outside'), 'OUTSIDE\n');
      repository.write('image.bin', Buffer.from([0, 1, 2]));
      if (isStaged) {
        const module = `160000,${'a'.repeat(40)},module`;
        repository.run(['update-index', '--add', '--cacheinfo', module]);
        repository.run(['add', 'image.bin']);
        await write();
        expect(files()).toEqual([
          ...['added image.bin (binary)', 'added module +1 -0 (submodule)'],
        ]);
        expect(changes()).toEqual({});
        return;
      }
      fs.symlinkSync(repository.sibling('outside'), at('link'));
      repository.write('large.txt', 'x'.repeat(1024 * 1024 + 1));
      fs.mkdirSync(at('inner'));
      repository.run(['init', '-q', 'inner']);
      const end = await write();
      expect(files()).toEqual([
        ...['added image.bin (binary)', 'added inner/ (not a file)'],
        ...['added large.txt (not read)', 'added link (not a file)'],
      ]);
      expect(changes()).toEqual({});
      expect(end).toMatchObject({ value: { shortened: ['large.txt'] } });
    },
  );

  it('is one in a folder that leads out of the repository', async () => {
    const { asked, repository, write } = made;
    repository.write('a.txt', '1\n');
    repository.commit('Begin');
    fs.mkdirSync(repository.sibling('away'));
    fs.writeFileSync(repository.sibling('away/in.txt'), 'OUTSIDE\n');
    const link = path.join(repository.root, 'linked');
    // On Windows git goes through such a folder as through any other. Elsewhere this is a link, which it does not follow.
    fs.symlinkSync(repository.sibling('away'), link, 'junction');
    await write();
    expect(asked[0]?.text).toContain('linked');
    expect(asked[0]?.text).not.toContain('OUTSIDE');
    const { root } = repository;
    const read = await readNewFile(root, 'linked/in.txt', { left: 1000 });
    expect(read).toMatchObject({ withheld: 'no-file', lines: [] });
  });

  it('is not told from a content that looks like a patch of another file', async () => {
    const { changes, repository, write } = made;
    repository.write('private.ini', '1\n');
    repository.write('z.txt', '1\n');
    repository.commit('Begin');
    repository.write(
      'private.ini',
      'diff --git a/z.txt b/z.txt\n@@ -1 +1 @@\nHIDDEN\n',
    );
    repository.write('z.txt', '2\n');
    await write({ namesOnly: PRIVATE });
    expect(changes()).toEqual({ 'z.txt': ['@@ -1 +1 @@', '-1', '+2'] });
  });
});

describe('a known secret', () => {
  let made: ReturnType<typeof messageSetup>;
  beforeEach(() => (made = messageSetup()));
  afterEach(() => made.repository.dispose());

  it('is hidden in lines, commits and the hint', async () => {
    const { asked, changes, part, repository, write } = made;
    repository.write('a.ini', 'DB_PASSWORD=former1\nx\n');
    repository.commit(`Use ${TOKEN}`);
    repository.write('a.ini', `DB_PASSWORD=later22\nx\nkey ${TOKEN}\n`);
    repository.write('b.ini', 'API_TOKEN=untracked3\n');
    await write({ hint: `first\npassword=hinted4 ${TOKEN}` });
    expect(changes()).toMatchObject({
      'a.ini': [
        ...['@@ -1,2 +1,3 @@', '-DB_PASSWORD=***', '+DB_PASSWORD=***'],
        ...[' x', '+key ***'],
      ],
      'b.ini': ['@@ -0,0 +1,1 @@', '+API_TOKEN=***'],
    });
    expect(part('recent-commits')).toBe('Use ***');
    expect(part('hint')).toBe('first\npassword=*** ***');
    expect(asked[0]?.text).not.toMatch(
      /ghp_|former1|later22|untracked3|hinted4/,
    );
  });

  it('is hidden when it is a private key, also in a change within one', async () => {
    const { asked, changes, part, repository, write } = made;
    const data = (letter: string) => letter.repeat(64);
    const key = (lines: readonly string[]) => [
      ...['-----BEGIN RSA PRIVATE KEY-----', ...lines, 'hOrTeNd=='],
      ...['-----END RSA PRIVATE KEY-----', 'after'],
    ];
    const lines = [...'abcdefghijkl'].map(data);
    repository.write('old', key(lines).join('\n'));
    repository.commit('Begin');
    repository.write('old', key(lines.with(6, data('X'))).join('\n'));
    repository.write('new', key(['sHoRt', data('Y')]).join('\n'));
    await write({ hint: key(['hInTeD']).join('\n') });
    expect(changes().new).toEqual([
      ...['@@ -0,0 +1,6 @@', '+***', '+***', '+***', '+***'],
      ...['+-----END RSA PRIVATE KEY-----', '+after'],
    ]);
    expect(changes().old).toEqual([
      ...[
        '@@ -5,7 +5,7 @@',
        ' ***',
        ' ***',
        ' ***',
        '-***',
        '+***',
        ' ***',
        ' ***',
        ' ***',
      ],
    ]);
    expect(part('hint')).toBe('***\nafter');
    // The key begins far above this change, and its last line is a short one.
    repository.commit('Again');
    const text = key(lines.with(6, data('X'))).with(-1, 'word');
    repository.write('old', text.join('\n'));
    await write();
    expect(changes().old).toEqual([
      ...['@@ -13,4 +13,4 @@', ' ***', ' ***'],
      ' -----END RSA PRIVATE KEY-----',
      ...['-after', '\\ No newline at end of file'],
      ...['+word', '\\ No newline at end of file'],
    ]);
    expect(asked[0]?.text).not.toMatch(/sHoRt|hOrTeNd|hInTeD|aaaa|XXXX|YYYY/);
  });

  it('is not in the heading of a change, for which git cuts an earlier line', async () => {
    const { asked, changes, repository, write } = made;
    const lines = [`const ${'k'.repeat(42)} = call("${TOKEN}");`];
    lines.push(...Array.from({ length: 12 }, (_, at) => `  ${at}`));
    repository.write('a.ts', lines.join('\n'));
    repository.commit('Begin');
    repository.write('a.ts', lines.with(-1, '  x').join('\n'));
    await write();
    expect(changes()['a.ts']?.[0]).toMatch(/^@@ [-+,\d ]+ @@$/);
    expect(asked[0]?.text).not.toMatch(/ghp_|const/);
  });

  it('is hidden also where a line is cut', async () => {
    const { asked, repository, write } = made;
    repository.write('a.txt', `${'x'.repeat(980)} ${TOKEN}\n`);
    await write();
    expect(asked[0]?.text).not.toContain('ghp_');
  });
});
