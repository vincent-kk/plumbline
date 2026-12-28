// filid:contract AC-platform-end-tree
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isWindows } from '@tests/helpers/system';
import { endTree } from '../lib/process/endTree';
import { isTreeAlive } from '../lib/process/isTreeAlive';
import { startChild } from '../lib/process/startChild';
import { exitOf } from '../lib/process/exitOf';
import { emptyTree } from '../lib/process/windows/emptyTree';
import { processTools } from '../lib/process/windows/processTools';
import { readProcessList } from '../lib/process/windows/readProcessList';
import { startedBelow } from '../lib/process/windows/startedBelow';
import type { ListedProcess, ProcessTools } from '../types/processTree';

const isAlive = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

describe('the end of a program and of what it started', () => {
  let folder: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'end-tree-'));
  });
  afterEach(() =>
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }),
  );

  it.each(['all', 'startedFirst'] as const)(
    'is waited for, by the order %s',
    async (order) => {
      const told = path.join(folder, 'pid');
      const inner = `require('node:fs').writeFileSync(${JSON.stringify(told)}, String(process.pid)); setInterval(() => {}, 1000)`;
      const outer = `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(inner)}], { stdio: 'ignore' }); setInterval(() => {}, 1000)`;
      const child = startChild(process.execPath, ['-e', outer], {
        ...{ cwd: folder, env: {}, stdio: 'ignore', ownGroup: true },
      });
      const pidOf = () =>
        fs.existsSync(told) ? Number(fs.readFileSync(told, 'utf8')) : 0;
      await expect.poll(pidOf).toBeGreaterThan(0);
      expect(isTreeAlive(child)).toBe(true);
      await endTree(child, 2_000, order);
      expect(isTreeAlive(child)).toBe(false);
      await expect.poll(() => isAlive(pidOf())).toBe(false);
    },
  );
});

/** A process of a made-up list; the number of its parent and its time say where it belongs. */
const listed = (
  pid: number,
  parent: number,
  name: string,
  began = pid,
): ListedProcess => ({ pid, parent, name, began });

describe('the processes that Windows lists', () => {
  it('are there on it, and on no other system', async () => {
    const own = expect.objectContaining({ pid: process.pid });
    expect(await processTools.list()).toEqual(
      isWindows() ? expect.arrayContaining([own]) : undefined,
    );
  });

  it('are read from its lines, without those that have no time', () => {
    const text =
      '0 0  System Idle Process\r\n12 4 638700000000 My tool.exe\r\n';
    expect(readProcessList(text)).toEqual([
      { pid: 12, parent: 4, began: 638700000000, name: 'My tool.exe' },
    ]);
  });

  it('are below one when they began after it, also by others', () => {
    const all = [
      ...[listed(10, 1, 'git.exe'), listed(11, 10, 'git.exe')],
      ...[listed(12, 11, 'sh.exe'), listed(20, 1, 'other.exe')],
      // It was started by an earlier process that had the number 10.
      listed(5, 10, 'editor.exe'),
    ];
    expect(startedBelow(10, all).map(({ pid }) => pid)).toEqual([11, 12]);
    expect(startedBelow(99, all)).toEqual([]);
  });
});

describe('the end of a program on Windows', () => {
  const ALL = [
    ...[listed(10, 1, 'git.exe'), listed(11, 10, 'conhost.exe')],
    ...[listed(12, 10, 'git.exe'), listed(13, 12, 'sh.exe')],
    ...[listed(14, 13, 'node.exe'), listed(15, 14, 'Git.exe')],
    ...[listed(16, 15, 'sh.exe'), listed(20, 1, 'node.exe')],
  ];
  /**
   * Stands for a git and for the system.
   * @param endsAfter - How many times its own programs are ended before it ends by itself.
   */
  const setup = (endsAfter: number) => {
    const asked: string[] = [];
    const child = {
      ...{ pid: 10, spawnfile: 'C:\\Git\\cmd\\GIT.EXE', signalCode: null },
      exitCode: null as number | null,
      kill: () => {
        asked.push('kill');
        child.exitCode = 1;
        return true;
      },
    };
    let left = endsAfter;
    const tools: ProcessTools = {
      list: async () => {
        asked.push('list');
        return ALL;
      },
      end: async (pids, isTree) => {
        asked.push(`${pids.join(' ')}${isTree ? ' with all below' : ''}`);
        left -= 1;
        if (isTree || left === 0) {
          child.exitCode = 1;
        }
        return true;
      },
    };
    return { asked, child, tools };
  };

  it('is that of all at once by default', async () => {
    const { asked, child, tools } = setup(1);
    await emptyTree(child, 100, 'all', tools);
    expect(asked).toEqual(['10 with all below']);
  });

  it('is told as that by a signal, which Windows itself does not tell', async () => {
    const { child, tools } = setup(1);
    await emptyTree(child, 100, 'all', tools);
    expect(exitOf(child)).toEqual({ exitCode: null, signal: 'SIGTERM' });
    const other = setup(1);
    await emptyTree(other.child, 5_000, 'startedFirst', other.tools);
    expect(exitOf(other.child)).toEqual({ exitCode: 1, signal: null });
    // It was through before the system came to end it.
    const late = setup(1);
    await emptyTree(late.child, 100, 'all', late.tools);
    expect(exitOf({ ...late.child, exitCode: 0 })).toEqual({
      ...{ exitCode: 0, signal: null },
    });
  });

  it('leaves a git to end by itself, once what the gits started is ended', async () => {
    const { asked, child, tools } = setup(1);
    await emptyTree(child, 5_000, 'startedFirst', tools);
    expect(asked).toEqual(['list', '13 14 16']);
  });

  it('looks again while it goes on, and ends all by force when its time is over', async () => {
    const { asked, child, tools } = setup(9);
    await emptyTree(child, 1_500, 'startedFirst', tools);
    expect(asked).toEqual([
      ...['list', '13 14 16', 'list', '13 14 16'],
      '10 with all below',
    ]);
  });

  it('comes by force only when its time is over, also where the system gives no list', async () => {
    const { asked, child, tools } = setup(9);
    tools.list = async () => undefined;
    const began = performance.now();
    await emptyTree(child, 300, 'startedFirst', tools);
    expect(performance.now() - began).toBeGreaterThan(290);
    expect(asked).toEqual(['10 with all below']);
    const own = setup(9);
    own.tools.list = async () => undefined;
    setTimeout(() => (own.child.exitCode = 0), 100);
    await emptyTree(own.child, 5_000, 'startedFirst', own.tools);
    expect(own.asked).toEqual([]);
  });

  it.each(['allUntilGone', 'startedFirst'] as const)(
    'is told only once it is there, for one that must not go on unseen: %s',
    async (order) => {
      const { asked, child, tools } = setup(9);
      let refused = 0;
      const { end } = tools;
      tools.list = async () => undefined;
      tools.end = async (...of) => (refused += 1) > 2 && end(...of);
      await emptyTree(child, 60, order, tools);
      expect([refused, child.exitCode]).toEqual([3, 1]);
      // It can wait for another one that does the work, and would be gone alone.
      expect(asked).toEqual(['10 with all below']);
    },
  );

  it('is at least that of the program where the system cannot be asked', async () => {
    const { asked, child, tools } = setup(9);
    tools.end = async () => false;
    await emptyTree(child, 100, 'all', tools);
    expect(asked).toEqual(['kill']);
  });

  it('asks nothing of one that has ended or never began', async () => {
    const { asked, child, tools } = setup(9);
    await emptyTree({ ...child, exitCode: 0 }, 100, 'startedFirst', tools);
    await emptyTree({ ...child, pid: undefined }, 100, 'all', tools);
    expect(asked).toEqual([]);
  });
});
