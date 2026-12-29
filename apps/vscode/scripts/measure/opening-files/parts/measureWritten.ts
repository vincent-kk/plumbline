import * as fs from 'node:fs';
import * as path from 'node:path';
import type { MeasuredCopy } from '../copyRepository';
import { openStore } from '../openStore';

const WRITE_MS = 40;
const DURATION_MS = 5000;
/** Longer than the rest between two blames of such a file. */
const REST_MS = 3000;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Measures what an open log costs that is written all the time, and that VS Code does not read again. */
export async function measureWritten(copy: MeasuredCopy): Promise<void> {
  const [file = ''] = copy.files;
  const at = path.join(copy.root, file);
  const { calls, documents, done, store } = openStore(copy, [file]);
  const before = calls();
  const writing = setInterval(() => fs.appendFileSync(at, 'x'), WRITE_MS);
  documents.forEach((document) => void store.refresh(document));
  await pause(DURATION_MS);
  clearInterval(writing);
  const { blames } = done;
  const during = calls() - before;
  await pause(REST_MS);
  console.log(
    `WRITTEN everyMs=${WRITE_MS} forMs=${DURATION_MS} blames=${blames} gitCalls=${during} blamesAfter=${done.blames - blames}`,
  );
  store.dispose();
}
