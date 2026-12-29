import type { ChildProcess } from 'node:child_process';
import type { EndOrder } from '../../types/processTree';
import { systemKind } from '../system/systemKind';
import { emptyGroup } from './group/emptyGroup';
import { emptyTree } from './windows/emptyTree';
import { processTools } from './windows/processTools';

/**
 * Ends a process and those it started, and waits until none is left that the system can tell. macOS and Linux ask them
 * first, all at once; Windows can only end them by force.
 * @param child - A process that was started with `ownGroup`.
 * @param graceMs - How long they have to end by themselves, and at most how long the system has to end them; see `EndOrder` for
 *   when Windows goes on after that.
 * @param order - Whom Windows ends first. `startedFirst` is for a program that must not be cut short, such as a git that
 *   changes a repository.
 */
export const endTree = (
  child: ChildProcess,
  graceMs: number,
  order: EndOrder,
): Promise<void> =>
  systemKind() === 'windows'
    ? emptyTree(child, graceMs, order, processTools)
    : emptyGroup(child, graceMs);
