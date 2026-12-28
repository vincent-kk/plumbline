// filid:contract AC-platform-programs
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findProgram } from '../lib/programs/findProgram';
import { launcherOf } from '../lib/programs/launcherOf';
import { usualPlaces } from '../lib/programs/usualPlaces';
import { systemKind } from '../lib/system/systemKind';

let folder: string;
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'programs-'));
});
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

/** Makes a file that may be started, and gives its path. */
const make = (name: string, text = '') => {
  const file = path.join(folder, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, { mode: 0o755 });
  return file;
};
const folders = (...names: string[]) =>
  names.map((name) => path.join(folder, name)).join(';');

describe('a program on the search path', () => {
  it('is the first of its name that may be started', () => {
    const kind = systemKind();
    const ending = kind === 'windows' ? '.exe' : '';
    fs.mkdirSync(path.join(folder, 'a', `tool${ending}`), { recursive: true });
    const file = make(`b/tool${ending}`);
    make(`c/tool${ending}`);
    const PATH = ['relative', 'a', 'b', 'c']
      .map((name) => (name === 'relative' ? name : path.join(folder, name)))
      .join(path.delimiter);
    expect(findProgram('tool', { PATH }, kind)).toBe(file);
    expect(findProgram('none', { PATH }, kind)).toBeUndefined();
    expect(findProgram('tool', {}, kind)).toBeUndefined();
  });

  it('has the first ending of PATHEXT on Windows, in a folder that may have quotes', () => {
    make('a/tool');
    make('a/tool.js');
    const shim = make('a/tool.cmd');
    const program = make('b/tool.exe');
    const env = {
      Path: `"${folders('a')}";${folders('b')}`,
      PathExt: '.JS;.EXE;.CMD',
    };
    expect(findProgram('tool', env, 'windows')).toBe(shim);
    expect(findProgram('tool.exe', env, 'windows')).toBe(program);
    make('a/tool.exe');
    expect(findProgram('tool', { Path: folders('b', 'a') }, 'windows')).toBe(
      program,
    );
  });

  it('is looked for again on Windows when its file or the search path is another', () => {
    const first = make('a/again.exe');
    const second = make('b/again.exe');
    const env = { Path: folders('a', 'b') };
    expect(findProgram('again', env, 'windows')).toBe(first);
    fs.rmSync(first);
    expect(findProgram('again', env, 'windows')).toBe(second);
    make('a/again.exe');
    expect(findProgram('again', { Path: folders('a') }, 'windows')).toBe(first);
  });
});

/** The lines by which npm finds the folder of its `.cmd`. */
const NPM_HEAD = [
  ...['@ECHO off', 'GOTO start', ':find_dp0', 'SET dp0=%~dp0', 'EXIT /b'],
  ...[':start', 'SETLOCAL', 'CALL :find_dp0'],
];
const npmScript = (program: string, options: string) =>
  [
    ...[...NPM_HEAD, '', `IF EXIST "%dp0%\\${program}.exe" (`],
    ...[`  SET "_prog=%dp0%\\${program}.exe"`, ') ELSE ('],
    ...[`  SET "_prog=${program}"`, ')', ''],
    `endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & set PATHEXT=%PATHEXT:;.JS;=;% & "%_prog%" ${options} "%dp0%\\node_modules\\tool\\cli.js" %*`,
    '',
  ].join('\r\n');
const PNPM_SCRIPT = [
  ...['@SETLOCAL', '@IF NOT DEFINED NODE_PATH ('],
  ...['  @SET "NODE_PATH=C:\\x\\node_modules"', ')'],
  '@IF EXIST "%~dp0\\node.exe" (',
  '  "%~dp0\\node.exe"  "%~dp0\\..\\store\\cli.mjs" %*',
  ') ELSE (',
  '  @SET PATHEXT=%PATHEXT:;.JS;=;%',
  '  node  "%~dp0\\..\\store\\cli.mjs" %*',
  ...[')', ''],
].join('\r\n');

describe('what is started for a program', () => {
  const start = (file: string, env = {}) => launcherOf(file, env, 'windows');

  it('is the program itself on macOS and Linux', () => {
    const shim = make('tool.cmd', npmScript('node', ''));
    expect(launcherOf(shim, {}, 'macos')).toEqual({ file: shim, args: [] });
    expect(launcherOf('git', {}, 'linux')).toEqual({ file: 'git', args: [] });
  });

  it('is on Windows the file that its name stands for', () => {
    const file = make('a/tool.exe');
    const env = { Path: folders('a') };
    expect(start('tool', env)).toEqual({ file, args: [] });
    expect(start(file)).toEqual({ file, args: [] });
  });

  it('is never a bare name on Windows, which would find a file of the working folder first', () => {
    make('a/tool.exe');
    expect(start('none', { Path: folders('a') })).toEqual({
      failure: 'ENOENT',
    });
    expect(start('tool')).toEqual({ failure: 'ENOENT' });
  });

  it('is Node with the script and its options for a .cmd of npm', () => {
    const shim = make(
      'npm/tool.cmd',
      npmScript('node', '--no-warnings --stack-size=99'),
    );
    const script = path.join(folder, 'npm/node_modules/tool/cli.js');
    const args = ['--no-warnings', '--stack-size=99', script];
    expect(start(shim)).toEqual({ failure: 'ENOENT' });
    const found = make('bin/node.exe');
    const env = { Path: folders('npm', 'bin') };
    expect(start('tool', env)).toEqual({ file: found, args });
    const beside = make('npm/node.exe');
    expect(start(shim, env)).toEqual({ file: beside, args });
  });

  it('is Node with the script for a .cmd of pnpm', () => {
    const shim = make('pnpm/tool.cmd', PNPM_SCRIPT);
    const args = [path.join(folder, 'store/cli.mjs')];
    const found = make('bin/node.exe');
    expect(start(shim, { Path: folders('bin') })).toEqual({
      file: found,
      args,
    });
    const beside = make('pnpm/node.exe');
    expect(start(shim, { Path: folders('bin') })).toEqual({
      file: beside,
      args,
    });
  });

  it('is the Node that the .cmd names, when it is there', () => {
    const node = make('other place/node.exe');
    const line = (sign: string) => `${sign}"${node}"  "%~dp0\\tool.cjs" %*\r\n`;
    const args = [path.join(folder, 'tool.cjs')];
    const npm = make('tool.cmd', [...NPM_HEAD, line('')].join('\r\n'));
    const pnpm = make('second.cmd', `@SETLOCAL\r\n${line('@')}`);
    const beside = make('node.exe');
    expect(start(npm)).toEqual({ file: node, args });
    expect(start(pnpm)).toEqual({ file: node, args });
    fs.rmSync(node);
    expect(start(npm)).toEqual({ file: beside, args });
  });

  it('is the program for a .cmd that starts an .exe', () => {
    const text = [
      ...NPM_HEAD,
      '"%dp0%\\node_modules\\tool\\bin\\tool.exe"   %*',
    ];
    const shim = make('tool.cmd', text.join('\r\n'));
    const file = path.join(folder, 'node_modules/tool/bin/tool.exe');
    expect(start(shim)).toEqual({ file, args: [] });
  });

  it.each([
    ['another program', npmScript('bash', '')],
    ['a variable', '"%dp0%\\node.exe" "%HOME%\\cli.js" %*'],
    ['no script', 'node --version %*'],
    ['a command of the shell', '@echo off\r\necho %1\r\n'],
    ['nothing', ''],
  ])('cannot be told for a .cmd with %s', (_, text) => {
    make('node.exe');
    expect(start(make('tool.cmd', text))).toEqual({ failure: 'ENOEXEC' });
  });

  it('is missing with a .cmd that is not there', () => {
    expect(start(path.join(folder, 'none.cmd'))).toEqual({
      failure: 'ENOENT',
    });
  });
});

describe('the usual places of a program', () => {
  it('are those of each system', () => {
    const home = '/home/me';
    expect(usualPlaces('gh', { home, env: {}, kind: 'macos' })).toEqual([
      '/opt/homebrew/bin/gh',
      '/usr/local/bin/gh',
    ]);
    expect(usualPlaces('claude', { home, env: {}, kind: 'macos' })).toEqual([
      '/opt/homebrew/bin/claude',
      '/usr/local/bin/claude',
      '/home/me/.local/bin/claude',
    ]);
    expect(usualPlaces('codex', { home, env: {}, kind: 'linux' })).toEqual([
      '/usr/bin/codex',
      '/usr/local/bin/codex',
      '/home/me/.local/bin/codex',
      '/home/linuxbrew/.linuxbrew/bin/codex',
    ]);
  });

  it('leave out on Windows the folders that no variable names', () => {
    const at = { home: 'C:\\me', kind: 'windows' } as const;
    const local = { LOCALAPPDATA: 'C:\\local' };
    expect(usualPlaces('codex', { ...at, env: local })).toEqual([
      'C:\\local\\Programs\\OpenAI\\Codex\\bin\\codex.exe',
      'C:\\me\\.local\\bin\\codex.exe',
      'C:\\local\\pnpm\\codex.cmd',
      'C:\\local\\Microsoft\\WinGet\\Links\\codex.exe',
      'C:\\me\\scoop\\shims\\codex.exe',
    ]);
    const env = { ProgramFiles: 'C:\\Program Files', APPDATA: 'C:\\roam' };
    expect(usualPlaces('gh', { ...at, env })).toEqual([
      'C:\\Program Files\\GitHub CLI\\gh.exe',
      'C:\\me\\scoop\\shims\\gh.exe',
    ]);
    expect(usualPlaces('codex', { ...at, env })).toEqual([
      'C:\\me\\.local\\bin\\codex.exe',
      'C:\\roam\\npm\\codex.cmd',
      'C:\\me\\scoop\\shims\\codex.exe',
    ]);
  });
});
