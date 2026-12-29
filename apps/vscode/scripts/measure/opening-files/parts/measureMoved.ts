import * as fs from 'node:fs';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import type { RepoChange } from '@plumbline/core/tools/repo';
import type { MeasuredCopy } from '../copyRepository';
import { openStore } from '../openStore';
import { spread } from '../spread';

const REFERENCE: RepoChange = {
  ...{ head: false, refs: true, shallow: false, grafts: false },
  ...{ gone: false, stopped: false },
};
/** Longer than any refresh of a small file takes. */
const REST_MS = 1500;
const rest = () => new Promise((done) => setTimeout(done, REST_MS));

/**
 * Measures what a fetch does to the open files: how many are still known, by how much work, and when all is quiet.
 * @param edited - How many of the files are saved with a line that is not committed. They stay so in the copy.
 */
export async function measureMoved(
  copy: MeasuredCopy,
  rounds: number,
  edited: number,
): Promise<void> {
  for (const file of copy.files.slice(0, edited)) {
    fs.appendFileSync(path.join(copy.root, file), '\n');
  }
  const { change, documents, done, records, store } = openStore(
    copy,
    copy.files,
  );
  for (const document of documents) {
    await store.refresh(document);
  }
  const known = () =>
    [...records.values()].filter(({ answer }) => answer !== undefined).length;
  const before = known();
  const times: number[] = [];
  for (let round = 0; round < rounds; round++) {
    for (const document of documents) {
      if (records.get(document.uri.toString())?.answer === undefined) {
        await store.refresh(document);
      }
    }
    const started = performance.now();
    Object.assign(done, { heads: 0, blames: 0, last: started });
    change(REFERENCE);
    await rest();
    times.push(done.last - started);
  }
  console.log(
    `REFERENCE files=${documents.length} edited=${edited} knownBefore=${before} knownAfter=${known()} headReads=${done.heads} blames=${done.blames} quietAfter: ${spread(times)}`,
  );
  store.dispose();
}
