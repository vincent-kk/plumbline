// Started by shortProcess.test.ts in a process of its own: opens the store of a folder, waits until it is ready and writes
// that down. It leaves the store open, so that only what the store itself waits for keeps the process alive.
import * as fs from 'node:fs';
import { createDiskCacheStore } from '../../lib/store/createDiskCacheStore';

const [folder, report] = process.argv.slice(2);
const store = createDiskCacheStore({
  folder,
  limits: () => ({ maxBytes: Infinity, maxIdleMs: Infinity }),
});
void store.ready.then(() => fs.writeFileSync(report, 'ready'));
