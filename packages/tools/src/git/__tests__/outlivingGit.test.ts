// filid:contract AC-git-outliving
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { outlivingGit } from '../lib/process/outlivingGit';
import { executableStamp } from '../lib/version/executableStamp';

let folder: string;
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'outliving-git-'));
});
afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

const make = (...parts: string[]) => {
  const file = path.join(folder, ...parts);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '', { mode: 0o755 });
  return file;
};

it('is the one of cmd for each true git of the same installation, whatever its folder is called', () => {
  const wrapper = make('Git', 'cmd', 'git.exe');
  for (const parts of [
    ['ucrt64', 'bin'],
    ['mingw64', 'bin'],
    // First on the search path of an editor that git itself has started.
    ['mingw64', 'libexec', 'git-core'],
  ]) {
    const file = make('Git', ...parts, 'git.exe');
    expect(outlivingGit(file, 'windows')).toBe(wrapper);
    expect(outlivingGit(file, 'macos')).toBe(file);
    // One git has one version, whichever way it is found.
    const env = { Path: path.dirname(file) };
    const stamp = executableStamp('git', env, 'windows');
    expect(stamp?.startsWith(`${wrapper}:`)).toBe(true);
  }
  expect(outlivingGit(wrapper, 'windows')).toBe(wrapper);
});

it('is the found one where there is no other', () => {
  const alone = make('Other', 'mingw64', 'bin', 'git.exe');
  expect(outlivingGit(alone, 'windows')).toBe(alone);
  const own = make('Git', 'mingw64', 'bin', 'own.exe');
  make('Git', 'cmd', 'git.exe');
  expect(outlivingGit(own, 'windows')).toBe(own);
});
