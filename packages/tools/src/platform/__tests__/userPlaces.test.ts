// filid:contract AC-platform-user-places
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isWindows } from '#tools/__tests__/helpers/system';
import { userCacheFolder } from '../lib/folders/userCacheFolder';
import { searchPathOnly } from '../lib/words/searchPathOnly';
import { shellKind } from '../lib/words/shellKind';
import { usualLineRatio } from '../lib/words/usualLineRatio';

describe('what each system has in its own way', () => {
  it.each([
    ['macos', { XDG_CACHE_HOME: '/x' }, '/me', '/me/Library/Caches'],
    ['linux', {}, '/me', '/me/.cache'],
    ['linux', { XDG_CACHE_HOME: '/x' }, '/me', '/x'],
    ['linux', { XDG_CACHE_HOME: 'x' }, '/me', '/me/.cache'],
    ['windows', { LocalAppData: 'D:\\l' }, 'C:\\me', 'D:\\l'],
    ['windows', {}, 'C:\\me', 'C:\\me\\AppData\\Local'],
    ['linux', { XDG_CACHE_HOME: '/x' }, '', undefined],
  ] as const)(
    'the folder for caches on %s with %o',
    (kind, env, home, folder) => {
      expect(userCacheFolder({ kind, env, home })).toBe(folder);
    },
  );

  it.each([
    ['/bin/zsh', 'macos', 'posix'],
    ['/usr/bin/fish', 'linux', 'posix'],
    ['/usr/local/bin/pwsh', 'linux', 'powershell'],
    ['C:\\Program Files\\Git\\bin\\bash.exe', 'windows', 'posix'],
    ['C:\\Windows\\System32\\cmd.exe', 'windows', 'cmd'],
    ['', 'windows', 'powershell'],
  ] as const)(
    'the shell %s on %s reads commands of %s',
    (shell, kind, read) => {
      expect(shellKind(shell, kind)).toBe(read);
    },
  );

  it('where a shell looks for a program: cmd in its own folder first, unless it is told not to', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'search-'));
    for (const name of ['of-repository', 'installed']) {
      fs.mkdirSync(path.join(folder, name));
      fs.writeFileSync(
        path.join(folder, name, 'tool.bat'),
        `@echo ${name}\r\n`,
      );
    }
    const Path = path.join(folder, 'installed');
    const cmd = 'C:\\Windows\\System32\\cmd.exe';
    const said = (env: Record<string, string>) =>
      String(
        spawnSync(cmd, ['/d', '/c', 'tool'], {
          ...{ cwd: path.join(folder, 'of-repository') },
          env: {
            SystemRoot: 'C:\\Windows',
            PATHEXT: '.EXE;.BAT',
            Path,
            ...env,
          },
        }).stdout ?? 'no cmd',
      ).trim();
    const answers = [said({}), said(searchPathOnly(cmd, 'windows'))];
    fs.rmSync(folder, { recursive: true });
    expect(answers).toEqual(
      isWindows() ? ['of-repository', 'installed'] : ['no cmd', 'no cmd'],
    );
    // No other shell looks there, and what a user starts from it is left alone.
    expect(searchPathOnly('pwsh.exe', 'windows')).toEqual({});
    expect(searchPathOnly('/bin/zsh', 'macos')).toEqual({});
  });

  it('the height of a line', () => {
    expect(usualLineRatio('macos')).toBe(1.5);
    expect(usualLineRatio('linux')).toBe(1.35);
    expect(usualLineRatio('windows')).toBe(1.35);
  });
});
