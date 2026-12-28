import { execFileSync } from 'node:child_process';

/**
 * Gives the memory of each process that draws this window, its pages among them. They are those that the parent of the
 * extension host has started to draw something.
 */
export function drawingBytes(): readonly number[] {
  const all = execFileSync('ps', ['-axo', 'ppid=,rss=,command='], {
    encoding: 'utf8',
  });
  return all
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(
      ([parent, , ...command]) =>
        Number(parent) === process.ppid &&
        command.join(' ').includes('--type=renderer'),
    )
    .map(([, kilobytes]) => Number(kilobytes) * 1024);
}
