import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { encodeShardHeader } from '../../lib/format/encodeShardHeader';
import { shardFileName } from '../../lib/format/shardFileName';

/** A temporary store folder for one test; `dispose` removes it. */
export function storeFolder() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-shards-'));
  let temps = 0;
  return {
    folder,
    /** A fresh temporary name inside the folder, as the store would make one. */
    tempName: () => `.tmp-test-${process.pid}-${(temps += 1)}`,
    shardPath: (sequence: number) =>
      path.join(folder, shardFileName(sequence, 'shard')),
    /** Writes shard `sequence` with a header of `version` and the given body. */
    writeShard: (
      sequence: number,
      body: Buffer = Buffer.alloc(0),
      version = 1,
    ) => {
      const header = encodeShardHeader(Buffer.alloc(8, sequence % 251));
      header.writeUInt16LE(version, 4);
      fs.writeFileSync(
        path.join(folder, shardFileName(sequence, 'shard')),
        Buffer.concat([header, body]),
      );
    },
    dispose: () => fs.rmSync(folder, { recursive: true, force: true }),
  };
}

/** A 16-byte slot filled with `n`. */
export const slotOf = (n: number) => Buffer.alloc(16, n);
