import type { Turning } from '#vscode/tools/page-kit';

/** The buttons of the bar whose icons tell what they began. */
export type TurningTool = 'fetch' | 'pull' | 'push' | 'refresh';

/** Knows which runs each button stands for, since one can end while another goes on. */
export interface Turns {
  /** @returns How the button looks now. */
  begin(tool: TurningTool, run: number): Turning;
  /** @param isDone - It did what it was to do, and the user was there. */
  end(tool: TurningTool, run: number, isDone: boolean): Turning | undefined;
  /** Forgets all of them, as for another repository. */
  clear(): void;
}

/** Creates it, with nothing running. */
export function createTurns(): Turns {
  const going = new Map<TurningTool, Set<number>>();
  const runsOf = (tool: TurningTool) => {
    const known = going.get(tool) ?? new Set();
    going.set(tool, known);
    return known;
  };
  return {
    begin: (tool, run) => {
      runsOf(tool).add(run);
      return 'running';
    },
    end: (tool, run, isDone) => {
      const runs = runsOf(tool);
      runs.delete(run);
      return runs.size > 0 ? 'running' : isDone ? 'done' : undefined;
    },
    clear: () => going.clear(),
  };
}
