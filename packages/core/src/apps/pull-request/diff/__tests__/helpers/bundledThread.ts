import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildSync } from 'esbuild';

/** Makes the file of the thread as the build does, in a folder of its own. */
export function bundledThread() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-bundle-'));
  const file = path.join(folder, 'comments.js');
  buildSync({
    entryPoints: [
      path.resolve(__dirname, '../../lib/comments/compiler/thread.ts'),
    ],
    ...{ bundle: true, format: 'cjs', platform: 'node', target: 'node20' },
    ...{ outfile: file, logLevel: 'silent' },
  });
  return { file, dispose: () => fs.rmSync(folder, { recursive: true }) };
}
