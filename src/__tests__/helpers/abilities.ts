import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { inTerminal } from './inTerminal';

/** Something that not every system can do. */
interface Ability {
  /** Tries it, in an empty folder that is deleted afterwards. One that throws is not there. */
  readonly isThere: (folder: string) => boolean;
  /** Why a test that needs it is left out, as the run tells it. */
  readonly lack: string;
}

const modeOf = (file: string) => fs.statSync(file).mode & 0o777;

/** What a test can need of the system, by the name that it gives to `needs`. */
export const ABILITIES = {
  symlinks: {
    isThere: (folder) => {
      fs.symlinkSync('a', path.join(folder, 'link'));
      return true;
    },
    lack: 'this system lets us make no symbolic link',
  },
  fileModes: {
    isThere: (folder) =>
      [0o755, 0o600].every((mode) => {
        fs.chmodSync(folder, mode);
        return modeOf(folder) === mode;
      }),
    lack: 'a file of this system keeps no mode',
  },
  modesThatRefuse: {
    isThere: (folder) => {
      const closed = path.join(folder, 'closed');
      fs.mkdirSync(closed, { mode: 0o000 });
      try {
        fs.readdirSync(closed);
        return false;
      } catch {
        return true;
      } finally {
        // What deletes a folder reads it first, which this one would refuse.
        fs.rmdirSync(closed);
      }
    },
    lack: 'a mode refuses nothing to this user',
  },
  anyName: {
    isThere: (folder) => {
      const name = 'a "b"?\n*\t';
      fs.writeFileSync(path.join(folder, name), '');
      return fs.readdirSync(folder).includes(name);
    },
    lack: 'this system allows not every letter in the name of a file',
  },
  signals: {
    // It does nothing to a process that runs. Windows knows only signals that end one.
    isThere: () => process.kill(process.pid, 'SIGCONT'),
    lack: 'no program hears a signal on this system',
  },
  processGroups: {
    isThere: () => {
      // The first of a group of its own, which goes on for longer than the question takes.
      const wait = 'setTimeout(() => undefined, 5000)';
      const options = { detached: true, stdio: 'ignore' } as const;
      const first = spawn(process.execPath, ['-e', wait], options);
      try {
        return process.kill(-Number(first.pid), 'SIGKILL');
      } finally {
        first.kill('SIGKILL');
      }
    },
    lack: 'this system finds no program whose starter has ended',
  },
  namedPipes: {
    isThere: (folder) => {
      const pipe = path.join(folder, 'pipe');
      spawnSync('mkfifo', [pipe]);
      return fs.lstatSync(pipe).isFIFO();
    },
    lack: 'this system has no named pipe among its files',
  },
  cutAppended: {
    isThere: (folder) => {
      const file = fs.openSync(path.join(folder, 'appended'), 'ax+');
      try {
        fs.ftruncateSync(file);
        return true;
      } finally {
        fs.closeSync(file);
      }
    },
    lack: 'a file that is open for appending alone cannot be cut here',
  },
  openFileList: {
    isThere: () => fs.readdirSync('/dev/fd').length > 0,
    lack: 'this system does not list the open files of a process',
  },
  terminal: {
    isThere: () => inTerminal('true').status === 0,
    lack: 'no terminal can be made here',
  },
} as const satisfies Readonly<Record<string, Ability>>;

/** The name of something that not every system can do. */
export type AbilityName = keyof typeof ABILITIES;

const found = new Map<AbilityName, boolean>();

/** Tells whether this system can do something. It is tried once in each process of the tests. */
export function hasAbility(name: AbilityName): boolean {
  const known = found.get(name);
  if (known !== undefined) {
    return known;
  }
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-ability-'));
  let isThere = false;
  try {
    isThere = ABILITIES[name].isThere(folder);
  } catch {
    // What cannot be tried is not there.
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
  found.set(name, isThere);
  return isThere;
}
