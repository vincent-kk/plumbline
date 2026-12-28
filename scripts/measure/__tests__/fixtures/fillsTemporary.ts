// Leaves a folder in the system's temporary folder and waits, for runMeasure.test.ts.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'left-by-entry-'));
fs.writeFileSync(path.join(folder, 'file'), 'text');
console.log('waiting');
if (process.argv[2] !== 'end') {
  setInterval(() => undefined, 1000);
}
