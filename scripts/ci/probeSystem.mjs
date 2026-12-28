// Prints facts about the system that it runs on: `node scripts/ci/probeSystem.mjs`. It judges nothing and never fails; a
// question that cannot be answered says why. All it makes is in one temporary folder. The product must behave where
// these facts differ, and what they are on Windows and Linux cannot be read anywhere.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { probeFiles } from './probe/files.mjs';
import { findGits } from './probe/gits.mjs';
import { probeNames } from './probe/names.mjs';
import { probeOutliving } from './probe/outliving.mjs';
import { probeOutputs } from './probe/outputs.mjs';
import { probeProcesses } from './probe/processes.mjs';
import { probeStarts } from './probe/starts.mjs';
import { probeStops } from './probe/stops.mjs';
import { probeWatch } from './probe/watch.mjs';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-'));
const gits = findGits();
/** The one that programs outside of a shell of git find. */
const usual = gits.find((one) => /\\cmd\\git\.exe$/i.test(one)) ?? gits[0];

const questions = {
  'The system': () => probeNames({ folder, gits, usual }),
  'What one start costs': () => probeStarts({ folder, gits }),
  'The processes of a git that waits in a hook': () =>
    probeProcesses({ folder, gits }),
  'What a stopped git leaves': () => probeStops({ folder, git: usual }),
  'A git whose starter is gone': () => probeOutliving({ folder, git: usual }),
  'What arrives in a file for output': () =>
    probeOutputs({ folder, git: usual }),
  'Files that are open': () => probeFiles(folder),
  'A watch of the folder of git': () => probeWatch({ folder, git: usual }),
};

for (const [title, ask] of Object.entries(questions)) {
  console.log(`\n## ${title}\n`);
  const started = Date.now();
  try {
    await ask();
  } catch (error) {
    console.log('could not be told:', error);
  }
  console.log(`(${((Date.now() - started) / 1000).toFixed(1)} s)`);
}
await sleep(500);
try {
  fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
} catch (error) {
  console.log('The temporary folder stays:', error.code);
}
console.log('\nPROBE_DONE');
process.exit(0);
