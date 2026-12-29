// filid:contract AC-extension-optimize
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GitError, GitRunner, Result } from '@plumbline/core/tools/git';
import type { RepoLocator } from '@plumbline/core/tools/repo';
import { registerOptimizeCommand } from '../lib/commands/registerOptimizeCommand';

const host = vi.hoisted(() => ({
  handler: undefined as (() => Promise<void>) | undefined,
  warnings: [] as string[],
  messages: [] as string[],
}));
vi.mock('vscode', async () => {
  const fake = await import('#vscode/__tests__/helpers/fakeVscode');
  return {
    ...fake,
    ProgressLocation: { Notification: 15 },
    commands: {
      registerCommand: (_id: string, handler: () => Promise<void>) => {
        host.handler = handler;
        return { dispose: () => undefined };
      },
    },
    window: {
      activeTextEditor: { document: { uri: fake.Uri.file('/repo/a.txt') } },
      showWarningMessage: (text: string) => host.warnings.push(text),
      showInformationMessage: (text: string) => host.messages.push(text),
      withProgress: (_options: unknown, task: () => unknown) => task(),
    },
  };
});

/** Runs the command over a git that answers `version`; returns the git calls it made. */
async function optimizeWith(
  version: Result<string, GitError>,
): Promise<(readonly string[])[]> {
  const calls: (readonly string[])[] = [];
  const runner: Pick<GitRunner, 'version' | 'run'> = {
    version: async () => version,
    run: async (_wt, args) => {
      calls.push(args);
      return { ok: true, value: new Uint8Array() };
    },
  };
  const locator: Pick<RepoLocator, 'locate'> = {
    locate: async () => ({
      ok: true,
      value: {
        worktree: {
          root: '/repo',
          gitDir: '/repo/.git',
          commonDir: '/repo/.git',
          partialClone: false,
        },
        path: new Uint8Array(),
      },
    }),
  };
  registerOptimizeCommand(runner, locator);
  await host.handler?.();
  return calls;
}

describe('Optimize Repository', () => {
  afterEach(() => {
    host.warnings.length = 0;
    host.messages.length = 0;
  });

  it('writes nothing with a git below the minimum version, and says why', async () => {
    const calls = await optimizeWith({
      ok: false,
      error: { kind: 'version-unsupported', version: 'git version 2.40.0' },
    });
    expect(calls).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(host.warnings).toEqual([
      'Optimize Repository failed: Git 2.50.0 or later is required, and git version 2.40.0 is installed.',
    ]);
  });

  it('writes nothing when git is missing, and says why', async () => {
    const calls = await optimizeWith({
      ok: false,
      error: { kind: 'git-missing' },
    });
    expect(calls).toEqual([]);
    expect(host.warnings).toEqual([
      'Optimize Repository failed: git was not found on the search path.',
    ]);
  });

  it('writes the commit graph with a supported git', async () => {
    const calls = await optimizeWith({ ok: true, value: '2.56.1' });
    expect(calls).toEqual([
      ['commit-graph', 'write', '--reachable', '--changed-paths'],
    ]);
    expect(host.warnings).toEqual([]);
    expect(host.messages).toHaveLength(1);
  });
});
