// Runs one TypeScript measurement entry: bundles it with esbuild (already a dependency)
// into the temporary folder and starts it with node, passing the remaining arguments.
// Usage: node scripts/measure/runMeasure.mjs <entry.ts> [arguments...]
// Measurement code is not product code: it never ships in the extension bundle. An entry
// that needs child processes forks its own bundle with a role argument.
import * as esbuild from 'esbuild';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/**
 * Variables that can make Node print or save what a request holds, the token included:
 * debug output of its modules, and options such as `--trace-tls` and `--tls-keylog`.
 */
const TELLTALE_VARIABLES = ['NODE_DEBUG', 'NODE_DEBUG_NATIVE', 'NODE_OPTIONS'];

/** The signals that end a run early; the folder is removed after them too. */
const ENDING_SIGNALS = ['SIGINT', 'SIGHUP', 'SIGTERM'];

/** The exit code a shell gives for a program a signal ended. */
const exitCodeOf = (signal) => 128 + os.constants.signals[signal];

const [entry, ...args] = process.argv.slice(2);
if (entry === undefined) {
  console.error(
    'usage: node scripts/measure/runMeasure.mjs <entry.ts> [arguments...]',
  );
  process.exit(2);
}

let child;
for (const signal of ENDING_SIGNALS) {
  process.on(signal, () => {
    if (child === undefined) {
      process.exit(exitCodeOf(signal));
    }
    child.kill(signal);
  });
}
const outdir = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-measure-'));
process.on('exit', () =>
  fs.rmSync(outdir, { recursive: true, force: true, maxRetries: 5 }),
);
// The entry's own temporary folder is inside, so that whatever ends it leaves nothing.
const temporary = path.join(outdir, 'tmp');
fs.mkdirSync(temporary);

const outfile = path.join(outdir, `${path.basename(entry, '.ts')}.cjs`);
// esbuild writes nothing itself: its process outlives a signal here for a moment, and would
// make the removed folder again.
const { outputFiles } = await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  // Only VS Code has this module. What is measured of the lenses gets that of the tests.
  alias: {
    vscode: path.join(
      import.meta.dirname,
      '../../src/__tests__/helpers/fakeVscode.ts',
    ),
  },
  outfile,
  logLevel: 'warning',
  write: false,
});
fs.writeFileSync(outfile, outputFiles[0].text);
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !TELLTALE_VARIABLES.includes(name.toUpperCase()),
  ),
);
child = spawn(process.execPath, [outfile, ...args], {
  stdio: 'inherit',
  env: { ...env, TMPDIR: temporary, TEMP: temporary, TMP: temporary },
});
child.on('close', (code, signal) =>
  process.exit(signal === null ? code : exitCodeOf(signal)),
);
