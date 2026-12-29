import type { ChildProcess } from 'node:child_process';
import * as path from 'node:path';
import { LOOK_AGAIN_MS, LOOK_MS } from '#core/tools/platform/constants/treeEnd';
import type {
  EndOrder,
  ProcessTools,
} from '#core/tools/platform/types/processTree';
import { markEnded } from './endedByForce';
import { isRunning } from './isRunning';
import { startedBelow } from './startedBelow';

/** The console that Windows adds to each program without one; it ends with that. */
const CONSOLE = 'conhost.exe';

type Started = Pick<
  ChildProcess,
  'pid' | 'exitCode' | 'signalCode' | 'spawnfile' | 'kill'
>;

/** Waits until a process has ended, at most until a time. */
async function untilEnded(child: Started, until: number): Promise<void> {
  while (isRunning(child) && Date.now() < until) {
    await new Promise((done) => setTimeout(done, LOOK_MS));
  }
}

/**
 * Ends a process and those it started on Windows, which knows no way to ask one to end.
 *
 * By `startedFirst` only what the started program runs is ended, over again until that program has ended by itself or its time is
 * over. Programs of its own name are spared, since they have to end in order as well: a git that is ended by force leaves its
 * locks. What cannot be found by the tree goes on.
 *
 * But for `all` this does not end before the started program has: it is ended by force again and again. That one alone is never
 * ended then, since it can wait for another that does the work and would go on unseen.
 * @param graceMs - How long the started program has to end by itself, and how long the system has each time.
 * @param tools - What the system does with processes.
 */
export async function emptyTree(
  child: Started,
  graceMs: number,
  order: EndOrder,
  tools: ProcessTools,
): Promise<void> {
  const { pid } = child;
  if (pid === undefined) {
    return;
  }
  const spared = [CONSOLE, path.win32.basename(child.spawnfile).toLowerCase()];
  const until = Date.now() + graceMs;
  while (order === 'startedFirst' && isRunning(child) && Date.now() < until) {
    const all = await tools.list();
    if (all === undefined) {
      await untilEnded(child, until);
      break;
    }
    const started = startedBelow(pid, all)
      .filter(({ name }) => !spared.includes(name.toLowerCase()))
      .map((one) => one.pid);
    if (started.length > 0 && isRunning(child)) {
      await tools.end(started, false);
    }
    await untilEnded(child, Math.min(until, Date.now() + LOOK_AGAIN_MS));
  }
  while (isRunning(child)) {
    markEnded(child);
    const isDone = await tools.end([pid], true);
    if (!isDone && order === 'all') {
      child.kill();
    }
    await untilEnded(child, Date.now() + graceMs);
    if (order === 'all') {
      return;
    }
  }
}
