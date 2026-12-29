// filid:contract AC-repo-locate-limit
import { describe, expect, it } from 'vitest';
import type { GitRunner } from '#core/tools/git';
import type { SystemKind } from '#core/tools/platform';
import { createRepoLocator } from '../lib/locate/createRepoLocator';

const ROOT = '/slow/repo';
/** The same as git writes it on Windows, where Node and VS Code write `c:\\slow\\repo`. */
const GIT_ROOT = 'C:/slow/repo';

/** A locator over a git that needs this long for each question about a slow folder, and what it was given each time. */
const setup = (needsMs: number, top = ROOT, kind: SystemKind = 'macos') => {
  const limits: number[] = [];
  const run: GitRunner['run'] = async ({ root }, args, options = {}) => {
    const { limitMs = Infinity } = options;
    if (args[0] !== 'rev-parse') {
      return { ok: false, error: { kind: 'exit', code: 1, stderr: '' } };
    }
    limits.push(limitMs);
    return root.includes('slow') && limitMs < needsMs
      ? { ok: false, error: { kind: 'killed', signal: 'SIGTERM' } }
      : {
          ok: true,
          value: Buffer.from(`${top}\n${top}/.git\n${top}/.git\n\n`),
        };
  };
  const unused = async () => {
    throw new Error('not modelled');
  };
  const stream = () => {
    throw new Error('not modelled');
  };
  const runner = { run, stream, runPathFiltered: unused, version: unused };
  const locator = createRepoLocator(runner, undefined, kind);
  return { limits, locate: async (file: string) => locator.locate(file) };
};

describe('the time that git has to find a repository', () => {
  it('grows for a folder where it was too short, until git has answered', async () => {
    const { limits, locate } = setup(35_000);
    const isFound = async () => (await locate(`${ROOT}/a.txt`)).ok;
    expect([await isFound(), await isFound(), await isFound()]).toEqual([
      ...[false, false, true],
    ]);
    expect(limits).toEqual([10_000, 20_000, 40_000]);
  });

  it('is enough at once for the other folders of that worktree, and as short as ever elsewhere', async () => {
    const { limits, locate } = setup(35_000);
    for (const file of ['src/a.txt', 'src/a.txt', 'src/a.txt', 'docs/b.txt']) {
      await locate(`${ROOT}/${file}`);
    }
    await locate('/slow/repository/c.txt');
    expect(limits.slice(3)).toEqual([40_000, 10_000]);
  });

  it('is enough for them also where git writes the worktree otherwise than the editor', async () => {
    const { limits, locate } = setup(35_000, GIT_ROOT, 'windows');
    for (const name of ['src/a.txt', 'src/a.txt', 'src/a.txt', 'docs/b.txt']) {
      await locate(`c:/slow/Repo/${name}`);
    }
    await locate('c:/slow/repository/c.txt');
    expect(limits.slice(3)).toEqual([40_000, 10_000]);
  });

  it('grows once for all who wait for one answer, and not without an end', async () => {
    const { limits, locate } = setup(Infinity);
    await Promise.all(['a', 'b'].map((name) => locate(`${ROOT}/${name}`)));
    for (let tries = 0; tries < 5; tries++) {
      await locate(`${ROOT}/a`);
    }
    expect(limits).toEqual([
      ...[10_000, 20_000, 40_000, 80_000, 120_000, 120_000],
    ]);
  });
});
