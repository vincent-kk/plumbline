import type { ListedProcess } from '#core/tools/platform/types/processTree';

const LINE = /^(\d+) (\d+) (\d+) (.+)$/;

/** Reads the lines of `listProcesses`. The few processes of the system without a time have no such line. */
export const readProcessList = (text: string): readonly ListedProcess[] =>
  text
    .split(/\r?\n/)
    .map((line) => LINE.exec(line))
    .filter((found) => found !== null)
    .map(([, pid, parent, began, name = '']) => ({
      ...{ pid: Number(pid), parent: Number(parent), began: Number(began) },
      name,
    }));
