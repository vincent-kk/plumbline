// filid:contract AC-repo-optimize
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import type { GitRunner } from '#core/tools/git';
import type { RunOptions } from '#core/tools/git/types/gitRunner';
import { hasCommitGraph } from '../lib/commitGraph/hasCommitGraph';
import { optimizeRepository } from '../lib/optimize/optimizeRepository';

/** The commit graph files of a repository: one file, or the chain's layers. */
const graphBytes = (gitDir: string) => {
  const info = path.join(gitDir, 'objects', 'info');
  const single = path.join(info, 'commit-graph');
  const chain = path.join(info, 'commit-graphs');
  const files = fs.existsSync(single)
    ? [single]
    : fs.existsSync(chain)
      ? fs
          .readdirSync(chain)
          .filter((name) => name.endsWith('.graph'))
          .map((name) => path.join(chain, name))
      : [];
  return Buffer.concat(files.map((file) => fs.readFileSync(file)));
};

describe('optimizeRepository on real git', () => {
  let repository: TestRepository | undefined;
  afterEach(() => repository?.dispose());

  it('leaves a commit graph with Bloom filter chunks', async () => {
    repository = TestRepository.create();
    repository.write('a.txt', 'a\n');
    repository.commit('One');
    repository.write('a.txt', 'b\n');
    repository.commit('Two');
    const commonDir = path.join(repository.root, '.git');
    expect(await hasCommitGraph({ commonDir })).toBe(false);
    expect(
      graphBytes(path.join(repository.root, '.git')).includes('BIDX'),
    ).toBe(false);
    expect(
      await optimizeRepository(testRunner(), { root: repository.root }),
    ).toEqual({ ok: true, value: undefined });
    const graph = graphBytes(path.join(repository.root, '.git'));
    expect([graph.includes('BIDX'), graph.includes('BDAT')]).toEqual([
      true,
      true,
    ]);
    expect(await hasCommitGraph({ commonDir })).toBe(true);
    // git keeps a list of several files in another place.
    fs.rmSync(path.join(commonDir, 'objects/info/commit-graph'));
    expect(await hasCommitGraph({ commonDir })).toBe(false);
    repository.run(['commit-graph', 'write', '--reachable', '--split']);
    expect(await hasCommitGraph({ commonDir })).toBe(true);
  });

  it('runs as a user action, never in the background', async () => {
    repository = TestRepository.create();
    repository.write('a.txt', 'a\n');
    repository.commit('One');
    const seen: Array<{
      args: readonly string[];
      options: RunOptions | undefined;
    }> = [];
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: (wt, args, options) => {
        seen.push({ args, options });
        return inner.run(wt, args, options);
      },
    };
    await optimizeRepository(runner, { root: repository.root });
    expect(seen).toEqual([
      {
        args: ['commit-graph', 'write', '--reachable', '--changed-paths'],
        options: { userAction: true, signal: undefined },
      },
    ]);
  });

  it('fails outside a repository', async () => {
    const folder = fs.mkdtempSync(
      path.join(os.tmpdir(), 'plumbline-not-a-repo-'),
    );
    try {
      expect(
        (await optimizeRepository(testRunner(), { root: folder })).ok,
      ).toBe(false);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});
