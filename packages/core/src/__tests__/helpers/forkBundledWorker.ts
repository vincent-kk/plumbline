// Starts verification workers: bundles a TypeScript entry with esbuild (already a
// dependency) and forks Node on the bundle; it never starts git (packages/vscode/src/INTENT.md).
import * as esbuild from 'esbuild';
import { fork } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/** A forked worker, without the process module's types. */
export interface WorkerProcess {
  /** Sends SIGKILL. */
  kill(): void;
  /** Resolves once the process has exited. */
  readonly exited: Promise<void>;
}

/**
 * Bundles `entry` into a temporary folder.
 * @returns A way to fork Node on the bundle with arguments, and `dispose` to delete it.
 */
export async function bundleWorker(entry: string): Promise<{
  fork(args: readonly string[]): WorkerProcess;
  dispose(): void;
}> {
  const outdir = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-worker-'));
  const outfile = path.join(outdir, `${path.basename(entry, '.ts')}.cjs`);
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    outfile,
    logLevel: 'warning',
  });
  return {
    fork: (args) => {
      const child = fork(outfile, [...args], { stdio: 'ignore' });
      const exited = new Promise<void>((resolve) =>
        child.once('exit', () => resolve()),
      );
      return { kill: () => child.kill('SIGKILL'), exited };
    },
    dispose: () => fs.rmSync(outdir, { recursive: true, force: true }),
  };
}
